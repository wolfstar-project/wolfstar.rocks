// oxlint-disable no-console
import { ABSENT_GUILD_PROBE_SHARE_MAX_MS } from "#server/utils/discord/cache";
import { instrumentDiscordApiCall } from "#server/utils/sentry/metrics";
import { useApi } from "#server/utils/shared";
import { readSharedCache, usesSharedCache, writeSharedCache } from "#server/utils/shared-cache";
import * as Sentry from "@sentry/nuxt";

/**
 * What a read of the bot's own guild list found. A list longer than
 * {@linkcode BOT_GUILD_LIST_MAX_PAGES} pages is not read to its end: Discord
 * answers one page a second, so its pages would cost more than the probes they
 * save.
 */
type BotGuildList = { kind: "Listed"; ids: string[] } | { kind: "TooLong" };

/** The most guilds Discord lists in one page of `GET /users/@me/guilds`. */
const BOT_GUILD_LIST_PAGE_SIZE = 200;
/** Discord answers one page a second: three pages take two seconds. */
const BOT_GUILD_LIST_MAX_PAGES = 3;
/**
 * How long a read of the list answers for every server list. Discord lets the
 * bot read its list once a second, so each server list cannot read its own.
 * A bot invited from the dashboard shows at once: the invite refreshes the
 * server list, which reads the list again. A bot invited from Discord itself
 * shows within this time, as it does in a probe that found it absent.
 */
const BOT_GUILD_LIST_TTL_MS = 60_000;
/**
 * How long a list too long to read answers. Its pages take two seconds and
 * spare nothing, and a bot's guild count does not fall below the cap in an
 * hour, so the server lists of that hour probe each guild at once.
 */
const TOO_LONG_BOT_GUILD_LIST_TTL_MS = 60 * 60_000;

/** How long a read of the list answers, by what it found. */
function listTtl(list: BotGuildList): number {
	return list.kind === "TooLong" ? TOO_LONG_BOT_GUILD_LIST_TTL_MS : BOT_GUILD_LIST_TTL_MS;
}
/**
 * How long an isolate of the Worker keeps the list it read. A refresh reaches
 * only its own isolate: the others read the list again within this time.
 */
const SETTLED_BOT_GUILD_LIST_TTL_MS = 10_000;
const BOT_GUILD_LIST_KEY = "discord:bot-guilds";

let remembered: { expires: number; list: Promise<BotGuildList | null> } | undefined;

async function fetchBotGuildList(): Promise<BotGuildList | null> {
	const api = useApi();
	const ids: string[] = [];
	let after: string | undefined;
	for (let page = 0; page < BOT_GUILD_LIST_MAX_PAGES; page++) {
		Sentry.metrics.count("discord_api.call", 1, {
			attributes: { endpoint: "users.getBotGuilds" },
		});
		const guilds = await instrumentDiscordApiCall("users.getBotGuilds", () =>
			api.users.getGuilds({
				limit: BOT_GUILD_LIST_PAGE_SIZE,
				...(after === undefined ? {} : { after }),
			}),
		).catch((error: unknown) => {
			console.warn("[discord] Could not list the bot's guilds, probing each guild", {
				error,
			});
			return null;
		});
		if (guilds === null) return null;
		for (const guild of guilds) ids.push(guild.id);
		if (guilds.length < BOT_GUILD_LIST_PAGE_SIZE) return { kind: "Listed", ids };
		after = guilds.at(-1)?.id;
	}
	return { kind: "TooLong" };
}

/**
 * How many refreshes of the list this isolate finished with a list. A read
 * that started before one may hold the list from before an invite.
 */
let refreshes = 0;

/**
 * Whether a list read since `at` may be written over the shared one. A fast
 * read finished before any refresh that follows an invite: the invite page
 * waits 1.5 s before it. A slower read, as one of several pages, may have
 * started before an invite whose refresh already wrote the newer list, so it
 * is written only when this isolate saw no refresh since, and the shared list
 * is not newer. A list too long to read holds no guild an invite could change.
 */
async function mayShare(list: BotGuildList, at: number, refreshesBefore: number): Promise<boolean> {
	if (list.kind === "TooLong" || Date.now() - at < ABSENT_GUILD_PROBE_SHARE_MAX_MS) return true;
	if (refreshes !== refreshesBefore) return false;
	const shared = await readSharedCache<BotGuildList>(
		BOT_GUILD_LIST_KEY,
		TOO_LONG_BOT_GUILD_LIST_TTL_MS,
	);
	return shared === null || shared.at <= at;
}

/** Reads the list from Discord and shares it with the other isolates. */
async function fetchAndShare(): Promise<BotGuildList | null> {
	const at = Date.now();
	const refreshesBefore = refreshes;
	const list = await fetchBotGuildList();
	if (list !== null && usesSharedCache() && (await mayShare(list, at, refreshesBefore))) {
		writeSharedCache(BOT_GUILD_LIST_KEY, { at, value: list }, listTtl(list));
	}
	return list;
}

async function readBotGuildList(fresh: boolean): Promise<BotGuildList | null> {
	const now = Date.now();
	if (!fresh && remembered && remembered.expires > now) return remembered.list;

	// On Workers a request may not wait on a promise another request started:
	// an isolate keeps the list it read as a value, for a shorter time.
	if (usesSharedCache()) {
		const refreshesBefore = refreshes;
		const entry = fresh
			? null
			: await readSharedCache<BotGuildList>(
					BOT_GUILD_LIST_KEY,
					TOO_LONG_BOT_GUILD_LIST_TTL_MS,
				);
		// The read allows the longest answer; a list of guilds has a shorter window.
		const shared = entry !== null && now - entry.at < listTtl(entry.value) ? entry : null;
		const list = shared?.value ?? (await fetchAndShare());
		// Only a refresh that read the list is newer than a read that was out meanwhile.
		if (fresh && list !== null) refreshes++;
		else if (refreshes !== refreshesBefore) {
			return remembered && remembered.expires > Date.now() ? remembered.list : list;
		}
		if (list !== null) {
			const until = (shared?.at ?? now) + listTtl(list);
			// A refresh here cannot reach another isolate's list of guilds, but no
			// invite changes a list too long to read.
			const expires =
				list.kind === "TooLong"
					? until
					: Math.min(until, now + SETTLED_BOT_GUILD_LIST_TTL_MS);
			remembered = { expires, list: Promise.resolve(list) };
		}
		return list;
	}

	const list = fetchAndShare();
	const entry = { expires: now + BOT_GUILD_LIST_TTL_MS, list };
	remembered = entry;
	void list.then((value) => {
		if (remembered !== entry) return;
		// A failed read is asked again by the next server list.
		if (value === null) remembered = undefined;
		else entry.expires = now + listTtl(value);
	});
	return list;
}

/**
 * The IDs of the guilds the bot is in, or `null` when the caller must probe
 * each guild instead: the list is too long to read, or Discord failed.
 * @param fresh Read the list from Discord, as the refresh after an invite does.
 */
export async function readBotGuildIds(fresh = false): Promise<ReadonlySet<string> | null> {
	const list = await readBotGuildList(fresh);
	return list?.kind === "Listed" ? new Set(list.ids) : null;
}

/** Forgets the list this process read. For tests. */
export function forgetBotGuildList() {
	remembered = undefined;
	refreshes = 0;
}

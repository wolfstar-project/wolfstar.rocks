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
 * Reads the list from Discord and shares it with the other isolates. A read
 * that took longer than {@linkcode ABSENT_GUILD_PROBE_SHARE_MAX_MS} may have
 * started before an invite whose refresh already wrote the newer list, so it
 * is not shared.
 */
async function fetchAndShare(): Promise<BotGuildList | null> {
	const at = Date.now();
	const list = await fetchBotGuildList();
	if (list !== null && usesSharedCache() && Date.now() - at < ABSENT_GUILD_PROBE_SHARE_MAX_MS) {
		writeSharedCache(BOT_GUILD_LIST_KEY, { at, value: list }, BOT_GUILD_LIST_TTL_MS);
	}
	return list;
}

async function readBotGuildList(fresh: boolean): Promise<BotGuildList | null> {
	const now = Date.now();
	if (!fresh && remembered && remembered.expires > now) return remembered.list;

	// On Workers a request may not wait on a promise another request started:
	// an isolate keeps the list it read as a value, for a shorter time.
	if (usesSharedCache()) {
		const shared = fresh
			? null
			: await readSharedCache<BotGuildList>(BOT_GUILD_LIST_KEY, BOT_GUILD_LIST_TTL_MS);
		const list = shared?.value ?? (await fetchAndShare());
		if (list !== null) {
			const expires = Math.min(
				(shared?.at ?? now) + BOT_GUILD_LIST_TTL_MS,
				now + SETTLED_BOT_GUILD_LIST_TTL_MS,
			);
			remembered = { expires, list: Promise.resolve(list) };
		}
		return list;
	}

	const list = fetchAndShare();
	const entry = { expires: now + BOT_GUILD_LIST_TTL_MS, list };
	remembered = entry;
	// A failed read is asked again by the next server list.
	void list.then((value) => {
		if (value === null && remembered === entry) remembered = undefined;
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
}

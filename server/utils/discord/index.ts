// oxlint-disable no-console
import type { ReadonlyGuildData } from "#server/database";
import type { GuildProbe } from "#server/utils/discord/cache";
import type {
	FlattenedGuild,
	LoginData,
	OauthFlattenedGuild,
	PartialOauthFlattenedGuild,
	TransformedLoginData,
} from "#shared/types";
import type { DiscordAPIError } from "@discordjs/rest";
import type {
	APIGuild,
	APIGuildMember,
	RESTAPIPartialCurrentUserGuild,
} from "discord-api-types/v10";
import type { H3Event } from "nitro/h3";
import {
	readProposedPermissionNodes,
	readSettings,
	readSettingsPermissionNodes,
} from "#server/database";
import { flattenGuild } from "#server/utils/ApiTransformers";
import { accessSubject } from "#server/utils/dashboard-access";
import { hasAdminPermissions } from "#server/utils/discord/admin";
import { readBotGuildIds } from "#server/utils/discord/bot-guilds";
import {
	buildGuildProbeKey,
	CURRENT_USER_CACHE_NAME,
	GUILD_CACHE_NAME,
	ABSENT_GUILD_PROBE_SHARE_MAX_MS,
	ABSENT_GUILD_PROBE_TTL_MS,
	guildProbeTtl,
	invalidateGuildCache,
	isGuildProbeInvalidated,
	rememberGuildProbe,
	removePersistedGuild,
	shouldRefreshCurrentUserCache,
	shouldRefreshGuildCache,
} from "#server/utils/discord/cache";
import {
	fetchCurrentUserAndGuildsWithRetry,
	fetchGuildMemberWithRetry,
} from "#server/utils/discord/oauth";
import { errors } from "#server/utils/errors";
import { guildNameToAcronym } from "#server/utils/guildNameToAcronym";
import { mapWithConcurrency } from "#server/utils/mapWithConcurrency";
import { instrumentDiscordApiCall, instrumentBotApiCall } from "#server/utils/sentry/metrics";
import { useApi } from "#server/utils/shared";
import { readSharedCache, usesSharedCache, writeSharedCache } from "#server/utils/shared-cache";
import { PermissionsBits } from "#shared/utils/bits";
import { resolveAccess } from "#shared/utils/dashboard-access";
import { seconds } from "#shared/utils/times";
import { cast } from "@sapphire/utilities";
import { isNullOrUndefined } from "@sapphire/utilities/isNullOrUndefined";
import * as Sentry from "@sentry/nuxt";
import {
	GuildDefaultMessageNotifications,
	GuildExplicitContentFilter,
	GuildFeature,
	GuildMFALevel,
	GuildPremiumTier,
	GuildVerificationLevel,
	Locale,
	PermissionFlagsBits,
} from "discord-api-types/v10";
import { createError } from "evlog";
import { defineCachedFunction } from "nitro/cache";
import { useRuntimeConfig } from "nuxt/server";
// Nitro v3 gives server code no global `$fetch`.
import { $fetch } from "ofetch";

async function getUserIdFromEvent(event: H3Event): Promise<string> {
	const session = await getUserSession(event);
	const userId = session?.user?.id;
	if (!userId) {
		throw errors.unauthorized();
	}
	return userId;
}

/**
 * @param proposedNodes Whether `settings` is a change not saved yet: its legacy
 * nodes are then read from it, not from the guild's cached manager, which
 * holds the saved ones.
 */
async function manage(
	guild: APIGuild,
	member: APIGuildMember,
	settings?: ReadonlyGuildData,
	proposedNodes = false,
) {
	if (!member.user || !member.user.id) {
		return false;
	}
	if (guild.owner_id === member.user.id) {
		return true;
	}

	const resolvedSettings = settings ?? (await readSettings(guild.id));

	// A dashboard access rule decides on its own: an allow opens the dashboard
	// without Manage Server, a deny keeps an admin out.
	const access = resolveAccess(
		accessSubject(guild, member),
		{ users: resolvedSettings.permissionsUsers, roles: resolvedSettings.permissionsRoles },
		guild.roles,
	);
	if (access !== null) {
		return access === "allow";
	}

	const nodes = proposedNodes
		? readProposedPermissionNodes(resolvedSettings)
		: readSettingsPermissionNodes(resolvedSettings);
	return (
		hasAdminPermissions(guild, member, resolvedSettings.rolesAdmin) &&
		((await nodes.run(member, "settings")) ?? true)
	);
}

async function getManageable(
	oauthGuild: RESTAPIPartialCurrentUserGuild,
	guild: APIGuild | undefined,
	userId: string,
	settings?: ReadonlyGuildData,
	prefetchedMember?: APIGuildMember | null,
): Promise<boolean> {
	if (oauthGuild.owner) {
		return true;
	}

	const oauthPermissions = BigInt(oauthGuild.permissions);
	const hasManageGuild = PermissionsBits.has(oauthPermissions, PermissionFlagsBits.ManageGuild);

	if (isNullOrUndefined(guild)) {
		return hasManageGuild;
	}

	const member =
		prefetchedMember !== undefined
			? (prefetchedMember ?? undefined)
			: await getMember(guild.id, userId).catch(() => undefined);
	if (!member) {
		return hasManageGuild;
	}

	return manage(guild, member, settings);
}

export async function transformGuild(
	userId: string,
	data: RESTAPIPartialCurrentUserGuild,
	options: {
		includeChannels?: boolean;
		/** Pre-fetched guild data. `null` = bot not in guild. `undefined` = fetch now. */
		prefetchedGuild?: APIGuild | null;
		/** Pre-fetched member data. `null` = no member. `undefined` = fetch if needed. */
		prefetchedMember?: APIGuildMember | null;
		/** Pre-fetched settings — skips the `readSettings` DB call inside `manage()`. */
		prefetchedSettings?: ReadonlyGuildData;
	} = {},
): Promise<OauthFlattenedGuild> {
	const {
		includeChannels = true,
		prefetchedGuild,
		prefetchedMember,
		prefetchedSettings,
	} = options;
	const guild =
		prefetchedGuild !== undefined
			? prefetchedGuild
			: (await probeBotGuildMembership(data.id)).guild;

	const channels =
		includeChannels && !isNullOrUndefined(guild)
			? await getGuildChannels(data.id).catch(() => [])
			: [];

	const mockGuild = cast<FlattenedGuild>({
		acronym: guildNameToAcronym(data.name),
		afkChannelId: null,
		afkTimeout: 0,
		applicationId: null,
		approximateMemberCount: data.approximate_member_count ?? 0,
		approximatePresenceCount: data.approximate_presence_count ?? 0,
		available: true,
		banner: null,
		channels,
		defaultMessageNotifications: GuildDefaultMessageNotifications.OnlyMentions,
		description: null,
		widgetEnabled: false,
		emojis: [],
		explicitContentFilter: GuildExplicitContentFilter.Disabled,
		icon: data.icon,
		id: data.id,
		joinedTimestamp: null,
		mfaLevel: GuildMFALevel.None,
		name: data.name,
		ownerId: data.owner ? userId : null,
		partnered: data.features.includes(GuildFeature.Partnered) ?? false,
		features: data.features,
		preferredLocale: Locale.EnglishUS,
		premiumSubscriptionCount: null,
		premiumTier: GuildPremiumTier.None,
		roles: [],
		splash: null,
		systemChannelId: null,
		vanityURLCode: null,
		verificationLevel: GuildVerificationLevel.None,
		verified: data.features.includes(GuildFeature.Verified) ?? false,
	});

	const serialized: PartialOauthFlattenedGuild = isNullOrUndefined(guild)
		? mockGuild
		: flattenGuild({
				...guild,
				channels,
			});

	return {
		...serialized,
		manageable: await getManageable(
			data,
			guild ?? undefined,
			userId,
			prefetchedSettings,
			prefetchedMember,
		),
		permissions: Number(data.permissions),
		wolfstarIsIn: !isNullOrUndefined(guild),
	};
}

/** How many guilds of a user's list are probed at once. */
const GUILD_PROBE_CONCURRENCY = 16;
/**
 * @param options.fresh Read the bot's guild list from Discord, as the refresh
 * after an invite does, instead of the copy another server list read.
 * @param options.waitUntil Keeps the request alive for a read nobody awaits, so
 * no database work outlives the request on Workers.
 */
export async function transformOauthGuildsAndUser(
	{ user, guilds }: LoginData,
	{
		fresh = false,
		prefetchedBotGuildIds,
		waitUntil,
	}: {
		fresh?: boolean;
		prefetchedBotGuildIds?: Promise<ReadonlySet<string> | null>;
		waitUntil: (promise: Promise<unknown>) => void;
	},
): Promise<TransformedLoginData> {
	if (!user || !guilds) {
		return { guilds, user };
	}

	const botGuildIds =
		guilds.length > GUILD_PROBE_CONCURRENCY
			? await (prefetchedBotGuildIds ?? readBotGuildIds(fresh))
			: null;
	// Each server progresses independently. A slow probe must not delay another
	// server's member or settings read. Live probes still detect a bot leaving.
	const transformedGuilds = await mapWithConcurrency(
		guilds,
		GUILD_PROBE_CONCURRENCY,
		(oauthGuild) => transformServerListGuild(user.id, oauthGuild, botGuildIds, waitUntil),
	);

	return { transformedGuilds, user };
}

async function transformServerListGuild(
	userId: string,
	oauthGuild: RESTAPIPartialCurrentUserGuild,
	botGuildIds: ReadonlySet<string> | null,
	waitUntil: (promise: Promise<unknown>) => void,
): Promise<OauthFlattenedGuild> {
	const guild =
		botGuildIds !== null && !botGuildIds.has(oauthGuild.id)
			? null
			: (await probeBotGuildMembership(oauthGuild.id)).guild;
	let member: APIGuildMember | null = null;
	let settings: ReadonlyGuildData | undefined;
	if (guild && !oauthGuild.owner) {
		// Settings are read beside the member but awaited only once the member is
		// known: a missing member keeps the OAuth-permissions fallback, which needs
		// no settings. Settings errors matter only when a member's access rules
		// must actually be checked.
		const settingsRead =
			guild.owner_id === userId ? undefined : settle(() => readSettings(guild.id));
		const memberResult = await settle(() => getMember(guild.id, userId));
		if (memberResult.status === "fulfilled") {
			member = memberResult.value;
			const settingsResult = await settingsRead;
			if (settingsResult?.status === "fulfilled") settings = settingsResult.value;
			else if (settingsResult && member.user?.id && member.user.id !== guild.owner_id)
				throw settingsResult.reason;
		} else if (settingsRead) {
			// Nobody awaits these settings, but their database work still belongs to the request.
			waitUntil(settingsRead);
		}
	}
	return transformGuild(userId, oauthGuild, {
		includeChannels: false,
		prefetchedGuild: guild,
		prefetchedMember: member,
		prefetchedSettings: settings,
	});
}

/** Runs `read` and answers its outcome as a value, so a result nobody awaits never rejects unhandled. */
function settle<T>(read: () => T | PromiseLike<T>): Promise<PromiseSettledResult<T>> {
	return Promise.resolve()
		.then(read)
		.then(
			(value): PromiseFulfilledResult<T> => ({ status: "fulfilled", value }),
			(reason: unknown): PromiseRejectedResult => ({ status: "rejected", reason }),
		);
}

export async function getCurrentToken(event: H3Event) {
	const tokens = await event.context.$authorization.resolveServerTokens();

	if (
		isNullOrUndefined(tokens) ||
		!("access_token" in tokens) ||
		isNullOrUndefined(tokens.access_token)
	) {
		throw errors.unauthorized();
	}

	return tokens;
}

export const canManage = async (
	guild: APIGuild,
	member: APIGuildMember,
	settings?: ReadonlyGuildData,
	proposedNodes = false,
) => {
	const shouldManage = await manage(guild, member, settings, proposedNodes);
	if (!shouldManage) {
		throw createError({
			message: "Insufficient permissions",
			status: 403,
			why: "You do not have the required permissions to manage this guild",
			fix: "Ask a server administrator to grant you the Manage Guild permission",
		});
	}
};

export const getCurrentUser = defineCachedFunction(
	async (event: H3Event) => {
		const tokens = await getCurrentToken(event);

		Sentry.metrics.count("discord_api.call", 1, {
			attributes: { endpoint: "users.getCurrent" },
		});
		Sentry.metrics.count("discord_api.call", 1, {
			attributes: { endpoint: "users.getGuilds" },
		});

		return fetchCurrentUserAndGuildsWithRetry(event, tokens);
	},
	{
		name: CURRENT_USER_CACHE_NAME,
		getKey: async (event: H3Event) => {
			const userId = await getUserIdFromEvent(event);
			return userId;
		},
		maxAge: seconds.fromHours(1),
		// Discord takes 2 to 4 seconds to list the servers of a member in many of
		// them. An older list is answered at once and read again behind it: the
		// list only labels servers, and each server's own routes read the member.
		swr: true,
		staleMaxAge: seconds.fromDays(1),
		shouldBypassCache: async (event: H3Event) => shouldRefreshCurrentUserCache(event),
	},
);

export const getCurrentMember = defineCachedFunction(
	async (event: H3Event, guildId: string) => {
		const tokens = await getCurrentToken(event);

		Sentry.metrics.count("discord_api.call", 1, {
			attributes: { endpoint: "users.getGuildMember", guild_id: guildId },
		});

		return fetchGuildMemberWithRetry(event, tokens, guildId);
	},
	{
		getKey: async (event: H3Event, guildId: string) => {
			const userId = await getUserIdFromEvent(event);
			return `user:${userId}:guild:${guildId}`;
		},
		maxAge: seconds.fromHours(1),
	},
);

export const getMember = defineCachedFunction(
	async (guildId: string, userId: string) => {
		const api = useApi();

		Sentry.metrics.count("discord_api.call", 1, {
			attributes: { endpoint: "guilds.getMember", guild_id: guildId },
		});
		const result = await instrumentDiscordApiCall(
			"guilds.getMember",
			() => api.guilds.getMember(guildId, userId),
			{ guild_id: guildId },
		).catch((error) => {
			const discordError = error as DiscordAPIError;

			let message = "";
			switch (discordError.code) {
				case 10_007: {
					// Unknown Member
					message = `Unknown Member: ${userId} in Guild: ${guildId}`;

					break;
				}
				default: {
					message = `Failed to fetch member: ${userId} in Guild: ${guildId}`;
				}
			}

			throw createError({
				cause: error,
				message,
				status: 500,
				why: "Discord API returned an error when fetching the guild member",
			});
		});
		return result;
	},
	{
		maxAge: seconds.fromHours(1),
		getKey: (guildId, userId) => `user:${userId}:guild:${guildId}`,
	},
);

export const getGuildChannels = defineCachedFunction(
	async (guildId: string) => {
		const api = useApi();
		Sentry.metrics.count("discord_api.call", 1, {
			attributes: { endpoint: "guilds.getChannels", guild_id: guildId },
		});
		const result = await instrumentDiscordApiCall(
			"guilds.getChannels",
			() => api.guilds.getChannels(guildId),
			{ guild_id: guildId },
		).catch((error: DiscordAPIError) => {
			throw createError({
				cause: error,
				message: `Failed to fetch channels for guild: ${guildId}`,
				status: 500,
				why: "Discord API returned an error when fetching the guild's channel list",
			});
		});
		return result;
	},
	{
		maxAge: seconds.fromHours(1),
	},
);

async function fetchBotGuildFromDiscord(guildId: string): Promise<APIGuild | null> {
	const api = useApi();
	Sentry.metrics.count("discord_api.call", 1, {
		attributes: { endpoint: "guilds.get", guild_id: guildId },
	});
	return instrumentDiscordApiCall(
		"guilds.get",
		() => api.guilds.get(guildId, { with_counts: true }),
		{ guild_id: guildId },
	).catch((error: DiscordAPIError) => {
		// 404 means the bot is not a member of this guild.
		if (error.status === 404) return null;
		throw createError({
			cause: error,
			message: `Failed to fetch guild: ${guildId}`,
			status: 500,
			why: "Discord API returned an error when fetching guild data",
		});
	});
}

export const getGuild = defineCachedFunction(
	async (guildId: string) => fetchBotGuildFromDiscord(guildId),
	{
		name: GUILD_CACHE_NAME,
		maxAge: seconds.fromHours(1),
		getKey: (guildId) => `guild:${guildId}`,
		validate: (entry) => !isNullOrUndefined(entry.value),
	},
);

/**
 * Live-probes bot guild membership. Returns `confirmedAbsent: true` only when
 * Discord responds 404 (bot not in guild), and then drops the stored
 * `getGuild` entry. On transient probe failures, falls back to that entry so
 * a valid cache is not discarded. A live answer is shared for a minute, or
 * ten when the bot is absent (`guildProbeTtl()`, `rememberGuildProbe()`), and
 * on Workers, where each isolate's memory is shared by few requests, through
 * the `cache` storage too.
 */
function probeBotGuildMembership(guildId: string): Promise<GuildProbe> {
	return rememberGuildProbe(guildId, async () => {
		const shared = await readSharedGuildProbe(guildId);
		if (shared !== null) return shared;

		try {
			// The answer is dated from when it was asked for, so a refresh made while
			// the request was out counts as newer than it.
			const at = Date.now();
			const guild = await fetchBotGuildFromDiscord(guildId);
			const tookMs = Date.now() - at;
			if (guild === null) {
				await removePersistedGuild(guildId);
			}
			const shareable = guild !== null || tookMs < ABSENT_GUILD_PROBE_SHARE_MAX_MS;
			if (usesSharedCache() && shareable && !isGuildProbeInvalidated(guildId, at)) {
				writeSharedCache(
					buildGuildProbeKey(guildId),
					{ at, value: guild },
					guildProbeTtl(guild === null),
				);
			}
			return { at, confirmedAbsent: guild === null, guild, live: true };
		} catch (error) {
			console.warn(
				`[discord] Live guild probe failed for ${guildId}, falling back to cache`,
				{
					error,
				},
			);
			const guild = await getGuild(guildId).catch(() => null);
			return { confirmedAbsent: false, guild, live: false };
		}
	});
}

/** The live probe another isolate of the Worker made within its window. */
async function readSharedGuildProbe(guildId: string): Promise<GuildProbe | null> {
	if (!usesSharedCache()) return null;
	const entry = await readSharedCache<APIGuild | null>(
		buildGuildProbeKey(guildId),
		ABSENT_GUILD_PROBE_TTL_MS,
	);
	if (entry === null || isGuildProbeInvalidated(guildId, entry.at)) return null;
	// The read allows the longest answer; one that found the bot has a shorter window.
	if (Date.now() - entry.at >= guildProbeTtl(entry.value === null)) return null;
	return { at: entry.at, confirmedAbsent: entry.value === null, guild: entry.value, live: true };
}

export async function resolveGuildForRequest(event: H3Event, guildId: string) {
	if (shouldRefreshGuildCache(event)) {
		await invalidateGuildCache(guildId);
	}
	const { guild, confirmedAbsent } = await probeBotGuildMembership(guildId);
	return confirmedAbsent ? null : guild;
}

export const fetchCommands = defineCachedFunction(
	async () => {
		const {
			public: { apiBaseUrl },
		} = useRuntimeConfig();
		Sentry.metrics.count("bot_api.call", 1, {
			attributes: { endpoint: "commands.fetch" },
		});
		const commands = await instrumentBotApiCall("commands.fetch", () =>
			$fetch<WolfCommand[]>(`${apiBaseUrl}/commands`, {
				credentials: "include",
				headers: {
					"Content-Type": "application/json",
				},
			}),
		);
		return commands;
	},
	{
		maxAge: seconds.fromHours(1),
		getKey: () => "commands",
	},
);

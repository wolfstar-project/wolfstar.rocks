import type { RESTAPIPartialCurrentUserGuild } from "discord-api-types/v10";
import { isGuildUnconfigured, readSettings } from "#server/database";
import { flattenGuild } from "#server/utils/ApiTransformers";
import {
	getCurrentMember,
	resolveGuildForRequest,
	canManage,
	getGuildChannels,
	transformGuild,
} from "#server/utils/discord/index";
import { getGuildParam } from "#server/utils/shared";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { GuildQuerySchema } from "#shared/schemas";
import { createError, useLogger } from "evlog";
import { defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nuxt/server";
import { parse } from "valibot";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuild",
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{ name: "guild", in: "path", required: true, schema: { type: "string" } },
			{ name: "shouldSerialize", in: "query", required: false, schema: { type: "boolean" } },
		],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							anyOf: [
								{
									type: "object",
									properties: {
										afkChannelId: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										afkTimeout: { type: "number" },
										applicationId: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										approximateMemberCount: { type: "number" },
										approximatePresenceCount: { type: "number" },
										banner: { anyOf: [{ type: "null" }, { type: "string" }] },
										defaultMessageNotifications: { type: "number" },
										description: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										widgetEnabled: { type: "boolean" },
										explicitContentFilter: { type: "number" },
										features: { type: "array", items: {} },
										icon: { anyOf: [{ type: "null" }, { type: "string" }] },
										id: { type: "string" },
										joinedTimestamp: {
											anyOf: [{ type: "null" }, { type: "number" }],
										},
										mfaLevel: { type: "number" },
										name: { type: "string" },
										acronym: { type: "string" },
										ownerId: { type: "string" },
										partnered: { type: "boolean" },
										preferredLocale: { type: "string" },
										premiumSubscriptionCount: { type: "number" },
										premiumTier: { type: "number" },
										splash: { anyOf: [{ type: "null" }, { type: "string" }] },
										systemChannelId: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										vanityURLCode: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										verificationLevel: { type: "number" },
										verified: { type: "boolean" },
										channels: { type: "array", items: { type: "object" } },
										emojis: { type: "array", items: { type: "object" } },
										permissions: { type: "number" },
										roles: { type: "array", items: { type: "object" } },
									},
								},
								{
									type: "object",
									properties: {
										channels: { type: "array", items: { type: "object" } },
										permissions: { type: "number" },
										manageable: { type: "boolean" },
										wolfstarIsIn: { type: "boolean" },
										setupPending: { type: "boolean" },
										joinedTimestamp: {
											anyOf: [{ type: "null" }, { type: "number" }],
										},
										ownerId: { anyOf: [{ type: "null" }, { type: "string" }] },
										description: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										name: { type: "string" },
										id: { type: "string" },
										afkChannelId: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										afkTimeout: { type: "number" },
										applicationId: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										approximateMemberCount: { type: "number" },
										approximatePresenceCount: { type: "number" },
										banner: { anyOf: [{ type: "null" }, { type: "string" }] },
										defaultMessageNotifications: { type: "number" },
										widgetEnabled: { type: "boolean" },
										explicitContentFilter: { type: "number" },
										icon: { anyOf: [{ type: "null" }, { type: "string" }] },
										mfaLevel: { type: "number" },
										acronym: { type: "string" },
										partnered: { type: "boolean" },
										preferredLocale: { type: "string" },
										premiumSubscriptionCount: { type: "number" },
										premiumTier: { type: "number" },
										splash: { anyOf: [{ type: "null" }, { type: "string" }] },
										systemChannelId: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										vanityURLCode: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										verificationLevel: { type: "number" },
										verified: { type: "boolean" },
										emojis: { type: "array", items: { type: "object" } },
										roles: { type: "array", items: { type: "object" } },
									},
								},
								{
									type: "object",
									properties: {
										setupPending: { type: "boolean" },
										afkChannelId: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										afkTimeout: { type: "number" },
										applicationId: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										approximateMemberCount: { type: "number" },
										approximatePresenceCount: { type: "number" },
										banner: { anyOf: [{ type: "null" }, { type: "string" }] },
										defaultMessageNotifications: { type: "number" },
										description: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										widgetEnabled: { type: "boolean" },
										explicitContentFilter: { type: "number" },
										features: { type: "array", items: {} },
										icon: { anyOf: [{ type: "null" }, { type: "string" }] },
										id: { type: "string" },
										joinedTimestamp: {
											anyOf: [{ type: "null" }, { type: "number" }],
										},
										mfaLevel: { type: "number" },
										name: { type: "string" },
										acronym: { type: "string" },
										ownerId: { type: "string" },
										partnered: { type: "boolean" },
										preferredLocale: { type: "string" },
										premiumSubscriptionCount: { type: "number" },
										premiumTier: { type: "number" },
										splash: { anyOf: [{ type: "null" }, { type: "string" }] },
										systemChannelId: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										vanityURLCode: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										verificationLevel: { type: "number" },
										verified: { type: "boolean" },
										channels: { type: "array", items: { type: "object" } },
										emojis: { type: "array", items: { type: "object" } },
										permissions: { type: "number" },
										roles: { type: "array", items: { type: "object" } },
									},
								},
							],
						},
					},
				},
			},
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"404": { description: "Not Found" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
			"500": { description: "Internal Server Error" },
		},
	},
});

export default defineWrappedResponseHandler(
	async (event) => {
		const log = useLogger(event);

		const guildId = getGuildParam(event);
		log.set({ guild: { id: guildId } });

		const { shouldSerialize } = await getValidatedQuery(event, (body) =>
			parse(GuildQuerySchema, body),
		);

		// The member does not wait on the guild: both are asked for at once.
		const memberRequest = getCurrentMember(event, guildId);
		// When the guild is missing the member is never awaited; keep its
		// failure from surfacing as an unhandled rejection.
		memberRequest.catch(() => undefined);
		const guild = await resolveGuildForRequest(event, guildId);
		if (!guild) {
			throw createError({
				message: "Guild not found",
				status: 404,
				why: `The bot is not a member of guild ${guildId}`,
			});
		}

		const member = await memberRequest;
		log.set({ member: { id: member.user.id } });

		const settings = await readSettings(guild.id);
		await canManage(guild, member, settings);

		const channels = await getGuildChannels(guild.id).catch((error) => {
			log.error(error);
			throw createError({
				message: "Failed to fetch channels",
				status: 500,
				why: `Discord API error while fetching channels for guild ${guildId}`,
				cause: error,
			});
		});

		const result = shouldSerialize
			? {
					...(await transformGuild(
						member.user.id,
						guild as RESTAPIPartialCurrentUserGuild,
						{
							includeChannels: false,
							prefetchedGuild: guild,
							prefetchedMember: member,
							prefetchedSettings: settings,
						},
					)),
					channels,
				}
			: flattenGuild({ ...guild, channels });
		log.set({
			result: { channelCount: channels.length, serialized: Boolean(shouldSerialize) },
		});
		return isGuildUnconfigured(guild.id) ? { ...result, setupPending: true } : result;
	},
	{
		auth: true,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(5) },
	},
);

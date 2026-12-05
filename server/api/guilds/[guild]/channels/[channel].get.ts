import type { H3Event } from "nitro/h3";
import { getGuild, getCurrentMember, canManage } from "#server/utils/discord/index";
import { getGuildParam } from "#server/utils/shared";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { isNullOrUndefined } from "@sapphire/utilities/isNullish";
import { createError, useLogger } from "evlog";
import { defineRouteMeta } from "nitro";
import { getRouterParam } from "nuxt/server";
import { serverFetch } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildChannelsChannel",
		security: [{ secureSession: [] }, { localSession: [] }],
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
										nsfw: { type: "boolean" },
										guildId: { anyOf: [{ type: "null" }, { type: "string" }] },
										topic: { anyOf: [{ type: "null" }, { type: "string" }] },
										lastMessageId: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										lastPinTimestamp: {
											anyOf: [{ type: "null" }, { type: "number" }],
										},
										rateLimitPerUser: { type: "number" },
										name: { type: "string" },
										parentId: { anyOf: [{ type: "null" }, { type: "string" }] },
										permissionOverwrites: {
											type: "array",
											items: { type: "object" },
										},
										rawPosition: { type: "number" },
										type: { type: "number" },
										flags: { type: "number" },
										id: { type: "string" },
										createdTimestamp: { type: "number" },
									},
								},
								{
									type: "object",
									properties: {
										bitrate: { type: "number" },
										userLimit: { type: "number" },
										rtcRegion: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										videoQualityMode: { type: "number" },
										guildId: { anyOf: [{ type: "null" }, { type: "string" }] },
										name: { type: "string" },
										parentId: { anyOf: [{ type: "null" }, { type: "string" }] },
										permissionOverwrites: {
											type: "array",
											items: { type: "object" },
										},
										rawPosition: { type: "number" },
										type: { type: "number" },
										flags: { type: "number" },
										id: { type: "string" },
										createdTimestamp: { type: "number" },
										lastMessageId: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										rateLimitPerUser: { type: "number" },
									},
								},
								{
									type: "object",
									properties: {
										topic: { anyOf: [{ type: "null" }, { type: "string" }] },
										lastMessageId: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										rateLimitPerUser: { type: "number" },
										lastPinTimestamp: {
											anyOf: [{ type: "null" }, { type: "number" }],
										},
										defaultAutoArchiveDuration: { type: "number" },
										availableTags: { type: "array", items: { type: "object" } },
										defaultThreadRateLimitPerUser: { type: "number" },
										defaultReactionEmoji: {
											anyOf: [{ type: "null" }, { type: "object" }],
										},
										defaultSortOrder: {
											anyOf: [{ type: "null" }, { type: "number" }],
										},
										guildId: { anyOf: [{ type: "null" }, { type: "string" }] },
										name: { type: "string" },
										parentId: { anyOf: [{ type: "null" }, { type: "string" }] },
										permissionOverwrites: {
											type: "array",
											items: { type: "object" },
										},
										rawPosition: { type: "number" },
										type: { type: "number" },
										flags: { type: "number" },
										id: { type: "string" },
										createdTimestamp: { type: "number" },
									},
								},
								{
									type: "object",
									properties: {
										guildId: { anyOf: [{ type: "null" }, { type: "string" }] },
										name: { type: "string" },
										parentId: { anyOf: [{ type: "null" }, { type: "string" }] },
										permissionOverwrites: {
											type: "array",
											items: { type: "object" },
										},
										rawPosition: { type: "number" },
										type: { type: "number" },
										flags: { type: "number" },
										id: { type: "string" },
										createdTimestamp: { type: "number" },
									},
								},
							],
						},
					},
				},
			},
			"400": { description: "Bad Request" },
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"404": { description: "Not Found" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
			"500": { description: "Internal Server Error" },
		},
	},
});

// `serverFetch` forwards the caller's `cookie` and `authorization` headers by
// default, so the channels route checks the same member. `json()` is typed
// with that route's response.
async function fetchGuildChannels(event: H3Event, guildId: string) {
	const response = await serverFetch(event, `/api/guilds/${guildId}/channels`);
	if (!response.ok) {
		throw new Error(`The channels route answered ${response.status}`);
	}
	return response.json();
}

export default defineWrappedResponseHandler(
	async (event) => {
		const log = useLogger(event);

		const guildId = getGuildParam(event);
		log.set({ guild: { id: guildId } });

		const guild = await getGuild(guildId);
		if (!guild) {
			throw createError({
				message: "Guild not found",
				status: 404,
				why: `The bot is not a member of guild ${guildId}`,
				fix: "check bot is a member of the guild",
			});
		}

		const currentMember = await getCurrentMember(event, guild.id);
		log.set({ member: { id: currentMember.user.id } });

		await canManage(guild, currentMember);

		const channelId = getRouterParam(event, "channel");
		if (isNullOrUndefined(channelId)) {
			throw createError({
				message: "Channel ID is required",
				status: 400,
				why: "No channel ID was provided in the request path",
				fix: "Include a valid channel snowflake ID in the URL",
			});
		}
		log.set({ channel: { id: channelId } });

		// In process: Nitro v3 gives server code no global `$fetch`.
		const channels = await fetchGuildChannels(event, guildId).catch((error) => {
			log.error(error);
			throw createError({
				message: "Failed to fetch channels",
				status: 500,
				why: `Discord API error while fetching channels for guild ${guildId}`,
				cause: error,
			});
		});

		const channel = channels.find((channel) => channel.id === channelId) ?? null;

		if (isNullOrUndefined(channel)) {
			throw createError({
				message: "Channel not found",
				status: 404,
				why: `No channel with ID "${channelId}" exists in guild ${guildId}`,
				fix: "Verify the channel ID is correct and belongs to this guild",
			});
		}

		return channel;
	},
	{
		auth: true,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(5) },
	},
);

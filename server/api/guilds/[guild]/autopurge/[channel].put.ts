import {
	auditAutoChannelChange,
	authorizeAutoChannelManager,
	readChannelParam,
	throwAutoChannelError,
	throwInvalidAutoChannelBody,
} from "#server/utils/auto-channels/route";
import { assertGuildTextChannel, setAutoPurge } from "#server/utils/auto-channels/write";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { parseAutoPurgeData } from "#shared/utils/auto-channels";
import { defineRouteMeta } from "nitro";
import { readBody, setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "putGuildsGuildAutopurgeChannel",
		description:
			"`PUT /api/guilds/:guild/autopurge/:channel`: sets the purge of a channel: `interval` in seconds, `filter` and its `value`. It answers 201 for a channel that had none, 200 for one that had it.",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							filter: {
								enum: [
									"any",
									"user",
									"contains",
									"notContains",
									"startsWith",
									"endsWith",
									"links",
									"invites",
									"images",
									"mentions",
									"embeds",
									"bots",
									"humans",
									"text",
								],
							},
							interval: { type: "integer" },
							value: { type: ["string", "null"] },
						},
						required: ["filter", "interval"],
					},
				},
			},
			description: "Validated by parseAutoPurgeData.",
		},
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							anyOf: [
								{ type: "null" },
								{
									type: "object",
									properties: {
										id: { type: "string" },
										channelId: { type: "string" },
										interval: { type: "number" },
										filter: { type: "string" },
										value: { anyOf: [{ type: "null" }, { type: "string" }] },
										nextRunAt: { type: "string" },
									},
								},
							],
						},
					},
				},
			},
			"201": {
				description: "Created",
				content: {
					"application/json": {
						schema: {
							anyOf: [
								{ type: "null" },
								{
									type: "object",
									properties: {
										id: { type: "string" },
										channelId: { type: "string" },
										interval: { type: "number" },
										filter: { type: "string" },
										value: { anyOf: [{ type: "null" }, { type: "string" }] },
										nextRunAt: { type: "string" },
									},
								},
							],
						},
					},
				},
			},
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

/**
 * `PUT /api/guilds/:guild/autopurge/:channel`: sets the purge of a channel: `interval` in seconds, `filter` and its `value`. It answers
 * 201 for a channel that had none, 200 for one that had it.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const channelId = readChannelParam(event);

		const parsed = parseAutoPurgeData(await readBody(event));
		if (parsed.errors) throwInvalidAutoChannelBody(parsed.errors);

		await assertGuildTextChannel(guild.id, channelId).catch(throwAutoChannelError);
		const { after, before } = await setAutoPurge(guild.id, channelId, parsed.data).catch(
			throwAutoChannelError,
		);

		auditAutoChannelChange(event, "autoPurge", channelId, before, after);
		setResponseStatus(event, before === null ? 201 : 200);
		return after;
	},
	{
		auth: true,
		authorize: authorizeAutoChannelManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(1) },
	},
);

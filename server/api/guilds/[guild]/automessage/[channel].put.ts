import {
	auditAutoChannelChange,
	authorizeAutoChannelManager,
	readChannelParam,
	throwAutoChannelError,
	throwInvalidAutoChannelBody,
} from "#server/utils/auto-channels/route";
import { assertGuildTextChannel, setAutoMessage } from "#server/utils/auto-channels/write";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { parseAutoMessageData } from "#shared/utils/auto-channels";
import { defineRouteMeta } from "nitro";
import { readBody, setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "putGuildsGuildAutomessageChannel",
		description:
			"`PUT /api/guilds/:guild/automessage/:channel`: sets the automatic message of a channel: `content`, `interval` in seconds and `mentions`. It answers 201 for a channel that had none, 200 for one that had it.",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							content: { type: "string" },
							interval: { type: "integer" },
							mentions: { type: "boolean" },
						},
						required: ["content", "interval", "mentions"],
					},
				},
			},
			description: "Validated by parseAutoMessageData.",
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
										content: { type: "string" },
										interval: { type: "number" },
										mentions: { type: "boolean" },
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
										content: { type: "string" },
										interval: { type: "number" },
										mentions: { type: "boolean" },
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
 * `PUT /api/guilds/:guild/automessage/:channel`: sets the automatic message of a channel: `content`, `interval` in seconds and `mentions`. It answers
 * 201 for a channel that had none, 200 for one that had it.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const channelId = readChannelParam(event);

		const parsed = parseAutoMessageData(await readBody(event));
		if (parsed.errors) throwInvalidAutoChannelBody(parsed.errors);

		await assertGuildTextChannel(guild.id, channelId).catch(throwAutoChannelError);
		const { after, before } = await setAutoMessage(guild.id, channelId, parsed.data).catch(
			throwAutoChannelError,
		);

		auditAutoChannelChange(event, "autoMessage", channelId, before, after);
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

import {
	auditAutoChannelChange,
	authorizeAutoChannelManager,
	readChannelParam,
	throwAutoChannelError,
	throwInvalidAutoChannelBody,
} from "#server/utils/auto-channels/route";
import { assertGuildTextChannel, setAutoDelete } from "#server/utils/auto-channels/write";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { parseAutoDeleteData } from "#shared/utils/auto-channels";
import { defineRouteMeta } from "nitro";
import { readBody, setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "putGuildsGuildAutodeleteChannel",
		description:
			"`PUT /api/guilds/:guild/autodelete/:channel`: sets the automatic deletion of a channel: `delay` in seconds, `allow` and `bots`. It answers 201 for a channel that had none, 200 for one that had it.",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							allow: {
								type: "array",
								items: {
									enum: [
										"links",
										"invites",
										"images",
										"mentions",
										"embeds",
										"text",
									],
								},
							},
							bots: { type: "boolean" },
							delay: { type: "integer" },
						},
						required: ["allow", "bots", "delay"],
					},
				},
			},
			description: "Validated by parseAutoDeleteData.",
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
										delay: { type: "number" },
										allow: { type: "array", items: {} },
										bots: { type: "boolean" },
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
										delay: { type: "number" },
										allow: { type: "array", items: {} },
										bots: { type: "boolean" },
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
 * `PUT /api/guilds/:guild/autodelete/:channel`: sets the automatic deletion of a channel: `delay` in seconds, `allow` and `bots`. It answers
 * 201 for a channel that had none, 200 for one that had it.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const channelId = readChannelParam(event);

		const parsed = parseAutoDeleteData(await readBody(event));
		if (parsed.errors) throwInvalidAutoChannelBody(parsed.errors);

		await assertGuildTextChannel(guild.id, channelId).catch(throwAutoChannelError);
		const { after, before } = await setAutoDelete(guild.id, channelId, parsed.data).catch(
			throwAutoChannelError,
		);

		auditAutoChannelChange(event, "autoDelete", channelId, before, after);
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

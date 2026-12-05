import { authorizeAutoChannelManager } from "#server/utils/auto-channels/route";
import { readAutoDeletes } from "#server/utils/auto-channels/write";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildAutodelete",
		description:
			"`GET /api/guilds/:guild/autodelete`: the channels whose messages are deleted, oldest first.",
		security: [{ secureSession: [] }, { localSession: [] }],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "array",
							items: {
								type: "object",
								properties: {
									id: { type: "string" },
									channelId: { type: "string" },
									delay: { type: "number" },
									allow: { type: "array", items: {} },
									bots: { type: "boolean" },
								},
							},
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

/** `GET /api/guilds/:guild/autodelete`: the channels whose messages are deleted, oldest first. */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		return readAutoDeletes(guild.id);
	},
	{
		auth: true,
		authorize: authorizeAutoChannelManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

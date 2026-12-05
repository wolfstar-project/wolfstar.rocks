import { authorizeAutoChannelManager } from "#server/utils/auto-channels/route";
import { readAutoPurges } from "#server/utils/auto-channels/write";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildAutopurge",
		description:
			"`GET /api/guilds/:guild/autopurge`: the channels that are purged, oldest first.",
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
									interval: { type: "number" },
									filter: { type: "string" },
									value: { anyOf: [{ type: "null" }, { type: "string" }] },
									nextRunAt: { type: "string" },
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

/** `GET /api/guilds/:guild/autopurge`: the channels that are purged, oldest first. */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		return readAutoPurges(guild.id);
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

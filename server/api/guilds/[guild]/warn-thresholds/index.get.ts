import { useManagedGuild } from "#server/utils/guilds/manager";
import { authorizeWarnThresholdManager, readWarnThresholds } from "#server/utils/warn-thresholds";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildWarnThresholds",
		description:
			"`GET /api/guilds/:guild/warn-thresholds`: the server's own warning thresholds, by their number of warnings.",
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
									count: { type: "number" },
									period: { type: "number" },
									action: { type: "string" },
									duration: { anyOf: [{ type: "null" }, { type: "number" }] },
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

/** `GET /api/guilds/:guild/warn-thresholds`: the server's own warning thresholds, by their number of warnings. */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		return readWarnThresholds(guild.id);
	},
	{
		auth: true,
		authorize: authorizeWarnThresholdManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

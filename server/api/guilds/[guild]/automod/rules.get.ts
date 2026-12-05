import { authorizeAutoModerationManager } from "#server/utils/automod/route";
import { readAutoModerationRules } from "#server/utils/automod/rules";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildAutomodRules",
		description:
			"`GET /api/guilds/:guild/automod/rules`: the auto-moderation rules of a guild, oldest first.",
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
									guildId: { type: "string" },
									name: { type: "string" },
									type: { type: "string" },
									enabled: { type: "boolean" },
									softAction: { type: "number" },
									hardAction: { type: "string" },
									hardActionDuration: {
										anyOf: [{ type: "null" }, { type: "number" }],
									},
									thresholdMaximum: { type: "number" },
									thresholdDuration: { type: "number" },
									ignoredRoles: { type: "array", items: { type: "string" } },
									ignoredChannels: { type: "array", items: { type: "string" } },
									options: { type: "object" },
									escalation: { type: "array", items: { type: "object" } },
									escalationDuration: { type: "number" },
									response: { anyOf: [{ type: "null" }, { type: "string" }] },
									logChannelId: { anyOf: [{ type: "null" }, { type: "string" }] },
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

/** `GET /api/guilds/:guild/automod/rules`: the auto-moderation rules of a guild, oldest first. */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		return readAutoModerationRules(guild.id);
	},
	{
		auth: true,
		authorize: authorizeAutoModerationManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

import { readAppealForms } from "#server/utils/appeals/forms";
import { authorizeAppealFormManager } from "#server/utils/appeals/route";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildAppealsForms",
		description:
			"`GET /api/guilds/:guild/appeals/forms`: the appeal forms of a guild, in their order.",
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
									description: { anyOf: [{ type: "null" }, { type: "string" }] },
									icon: { anyOf: [{ type: "null" }, { type: "string" }] },
									enabled: { type: "boolean" },
									lockReason: { anyOf: [{ type: "null" }, { type: "string" }] },
									types: { type: "array", items: {} },
									requiredRoles: { type: "array", items: { type: "string" } },
									restrictedRoles: { type: "array", items: { type: "string" } },
									questions: { type: "array", items: {} },
									position: { type: "number" },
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

/** `GET /api/guilds/:guild/appeals/forms`: the appeal forms of a guild, in their order. */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		return readAppealForms(guild.id);
	},
	{
		auth: true,
		authorize: authorizeAppealFormManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

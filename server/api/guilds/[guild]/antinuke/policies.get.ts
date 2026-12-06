import { authorizeAntiNukeManager } from "#server/utils/anti-nuke/route";
import { readAntiNukePolicies } from "#server/utils/anti-nuke/write";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { resolveAntiNukePolicies } from "#shared/utils/anti-nuke";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildAntinukePolicies",
		description:
			"`GET /api/guilds/:guild/antinuke/policies`: the policy of every category, in the bot's order. A category the server did not set answers the bot's default, with `isDefault` true.",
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
									category: { type: "string" },
									enabled: { type: "boolean" },
									threshold: { type: "integer" },
									window: { type: "integer" },
									punishment: { type: "string" },
									duration: { type: ["integer", "null"] },
									isDefault: { type: "boolean" },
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

/**
 * `GET /api/guilds/:guild/antinuke/policies`: the policy of every category. Any
 * manager reads them; only the owner and the immune users change them.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		return resolveAntiNukePolicies(await readAntiNukePolicies(guild.id));
	},
	{
		auth: true,
		authorize: authorizeAntiNukeManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

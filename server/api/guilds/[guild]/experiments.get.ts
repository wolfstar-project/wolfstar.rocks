import type { GuildExperimentsResponse } from "#shared/utils/experiments";
import { eligibleSettings } from "#server/utils/experiments";
import { authorizeGuildManager, useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildExperiments",
		description:
			"`GET /api/guilds/:guild/experiments`: the settings behind an experiment of Ring that the server may use. The page shows the others as absent, and `settings.patch` refuses to turn them on. Not cached: it reads Ring's snapshot, which the server keeps for a minute itself.",
		security: [{ secureSession: [] }, { localSession: [] }],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: { settings: { type: "array", items: { type: "string" } } },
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
 * `GET /api/guilds/:guild/experiments`: the settings behind an experiment of
 * Ring that the server may use. The page shows the others as absent, and
 * `settings.patch` refuses to turn them on. Not cached: it reads Ring's
 * snapshot, which the server keeps for a minute itself.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<GuildExperimentsResponse> => {
		const { guild } = useManagedGuild(event);
		return { settings: await eligibleSettings(guild.id) };
	},
	{
		auth: true,
		authorize: authorizeGuildManager("Insufficient permissions to read the experiments"),
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

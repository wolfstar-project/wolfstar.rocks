import type { JoinGuardRulesResponse } from "#shared/utils/join-guard";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { authorizeJoinGuardManager } from "#server/utils/join-guard/route";
import { readJoinGuardRules } from "#server/utils/join-guard/rules";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildJoinguardRules",
		description:
			"`GET /api/guilds/:guild/joinguard/rules`: the rules of the join guard of a guild, oldest first.",
		security: [{ secureSession: [] }, { localSession: [] }],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: { rules: { type: "array", items: { type: "object" } } },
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

/** `GET /api/guilds/:guild/joinguard/rules`: the rules of the join guard of a guild, oldest first. */
export default defineWrappedResponseHandler(
	async (event): Promise<JoinGuardRulesResponse> => {
		const { guild } = useManagedGuild(event);
		return { rules: await readJoinGuardRules(guild.id) };
	},
	{
		auth: true,
		authorize: authorizeJoinGuardManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

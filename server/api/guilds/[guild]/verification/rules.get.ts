import type { VerificationRulesResponse } from "#shared/utils/verification";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { authorizeVerificationManager } from "#server/utils/verification/route";
import { readVerificationRules } from "#server/utils/verification/rules";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildVerificationRules",
		description:
			"`GET /api/guilds/:guild/verification/rules`: the rules of the verification of a guild, oldest first.",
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

/** `GET /api/guilds/:guild/verification/rules`: the rules of the verification of a guild, oldest first. */
export default defineWrappedResponseHandler(
	async (event): Promise<VerificationRulesResponse> => {
		const { guild } = useManagedGuild(event);
		return { rules: await readVerificationRules(guild.id) };
	},
	{
		auth: true,
		authorize: authorizeVerificationManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

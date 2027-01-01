import type { VerificationStagesState } from "#shared/utils/verification-stages";
import { verificationStageStore } from "#server/database/settings/verification/store";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { authorizeVerificationManager } from "#server/utils/verification/route";
import { readVerificationStagesState } from "#server/utils/verification/stages-route";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildVerification",
		description:
			"`GET /api/guilds/:guild/verification`: the stages of the verification of a guild in order and where its message is, the counts of the last seven days, what is blocked, and the revision a write sends back. Never cached: a write is checked against the revision this answers.",
		security: [{ secureSession: [] }, { localSession: [] }],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								revision: { type: "number" },
								messageChannelId: { anyOf: [{ type: "null" }, { type: "string" }] },
								stages: { type: "array", items: { type: "object" } },
								week: {
									type: "object",
									properties: {
										passed: { type: "number" },
										failed: { type: "number" },
										waiting: { type: "number" },
									},
								},
								weekByStage: { type: "object" },
								blockers: { type: "array", items: { type: "object" } },
								captchaAvailable: { type: "boolean" },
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
 * `GET /api/guilds/:guild/verification`: the stages of the verification of a
 * guild in order and where its message is, the counts of the last seven days,
 * what is blocked, and the revision a write sends back. The switch, the roles
 * and the log channel are settings of the guild. Never cached: a write is checked against
 * the revision this answers.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<VerificationStagesState> => {
		const { guild } = useManagedGuild(event);
		return readVerificationStagesState(verificationStageStore, guild);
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

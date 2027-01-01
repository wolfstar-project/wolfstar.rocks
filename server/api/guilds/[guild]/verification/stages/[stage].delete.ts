import type { VerificationStagesState } from "#shared/utils/verification-stages";
import { verificationStageStore } from "#server/database/settings/verification/store";
import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	authorizeVerificationManager,
	parseVerificationInput,
	readVerificationRowParam,
} from "#server/utils/verification/route";
import { deleteVerificationStage } from "#server/utils/verification/stages";
import {
	auditVerificationStageChange,
	readVerificationStagesState,
	unwrapVerificationChange,
} from "#server/utils/verification/stages-route";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { VerificationRevisionQuerySchema } from "#shared/schemas/verification-stages";
import { defineRouteMeta } from "nitro";
import { getQuery } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "deleteGuildsGuildVerificationStagesStage",
		description:
			'`DELETE /api/guilds/:guild/verification/stages/:stage?revision=`: deletes a stage and closes the gap it leaves in the sequence. The members on the stage keep its name, and lose the stage. Answers the stages; 404 `{ code: "unknown" }`; 409 `{ code: "conflict" }` when the verification changed since that revision.',
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{ name: "guild", in: "path", required: true, schema: { type: "string" } },
			{ name: "stage", in: "path", required: true, schema: { type: "string" } },
			{
				name: "revision",
				in: "query",
				required: true,
				schema: { type: "string", pattern: "^\\d{1,9}$" },
			},
		],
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
 * `DELETE /api/guilds/:guild/verification/stages/:stage?revision=`: deletes a
 * stage and closes the gap it leaves in the sequence. The members on
 * the stage keep its name, and lose the stage. Answers the stages;
 * 404 `{ code: "unknown" }`; 409 `{ code: "conflict" }` when the verification
 * changed since that revision.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<VerificationStagesState> => {
		const { guild } = useManagedGuild(event);
		const stageId = readVerificationRowParam(event, "stage");
		const { revision } = parseVerificationInput(
			VerificationRevisionQuerySchema,
			getQuery(event),
			"query",
		);

		const stage = unwrapVerificationChange(
			await deleteVerificationStage(verificationStageStore, guild.id, revision, stageId),
		);

		auditVerificationStageChange(event, stage, null, stage.name);
		return readVerificationStagesState(verificationStageStore, guild);
	},
	{
		auth: true,
		authorize: authorizeVerificationManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(1) },
	},
);

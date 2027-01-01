import type { VerificationStagesState } from "#shared/utils/verification-stages";
import { verificationStageStore } from "#server/database/settings/verification/store";
import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	authorizeVerificationManager,
	parseVerificationInput,
} from "#server/utils/verification/route";
import { reorderVerificationStages } from "#server/utils/verification/stages";
import {
	auditVerificationOrderChange,
	readVerificationStagesState,
	unwrapVerificationChange,
} from "#server/utils/verification/stages-route";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { VerificationStageOrderBodySchema } from "#shared/schemas/verification-stages";
import { defineRouteMeta } from "nitro";
import { readBody } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "putGuildsGuildVerificationStagesOrder",
		description:
			'`PUT /api/guilds/:guild/verification/stages/order`: puts the stages in a new order. The body names every stage of the guild once, first to last, and carries the revision the page read. Answers the stages; 400 `{ code: "invalid" }` for an order that is not one of these stages; 409 `{ code: "conflict" }` when the verification changed since that revision.',
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							revision: { type: "integer", minimum: 0 },
							order: {
								type: "array",
								items: { type: "string", pattern: "^\\d{1,18}$" },
								maxItems: 5,
							},
						},
						required: ["revision", "order"],
					},
				},
			},
			description: "Validated by VerificationStageOrderBodySchema.",
		},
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
 * `PUT /api/guilds/:guild/verification/stages/order`: puts the stages in a new
 * order. The body names every stage of the guild once, first to last, and
 * carries the revision the page read. Answers the stages; 400
 * `{ code: "invalid" }` for an order that is not one of these stages; 409
 * `{ code: "conflict" }` when the verification changed since that revision.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<VerificationStagesState> => {
		const { guild } = useManagedGuild(event);
		const body = parseVerificationInput(
			VerificationStageOrderBodySchema,
			await readBody(event),
		);

		const { before, after } = unwrapVerificationChange(
			await reorderVerificationStages(
				verificationStageStore,
				guild.id,
				body.revision,
				body.order,
			),
		);

		auditVerificationOrderChange(event, before, after);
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

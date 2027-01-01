import type { VerificationStage, VerificationStagesState } from "#shared/utils/verification-stages";
import { verificationStageStore } from "#server/database/settings/verification/store";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { isVerificationCaptchaAvailable } from "#server/utils/verification/captcha";
import {
	canGiveVerificationRole,
	fetchVerificationDiscordFacts,
} from "#server/utils/verification/discord";
import {
	authorizeVerificationManager,
	parseVerificationInput,
	readVerificationRowParam,
} from "#server/utils/verification/route";
import { updateVerificationStage } from "#server/utils/verification/stages";
import {
	auditVerificationStageChange,
	readVerificationStagesState,
	unwrapVerificationChange,
} from "#server/utils/verification/stages-route";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { VerificationStagePatchBodySchema } from "#shared/schemas/verification-stages";
import { isDeepEqual } from "#shared/utils/isDeepEqual";
import { defineRouteMeta } from "nitro";
import { readBody } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "patchGuildsGuildVerificationStagesStage",
		description:
			'`PATCH /api/guilds/:guild/verification/stages/:stage`: edits a stage. The body has the fields that change and the revision the page read; the stage they make with the others is checked whole. Answers the stages; 404 `{ code: "unknown" }`, and the refusals of `POST`. Only a role that differs from the stored one is checked, so a role that WolfStar can no longer give does not keep the stage from being renamed or switched off.',
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							revision: { type: "integer", minimum: 0 },
							stage: {
								type: "object",
								properties: {
									name: { type: "string", maxLength: 1000 },
									enabled: { type: "boolean" },
									audience: { enum: ["Everyone", "Flagged"], type: "string" },
									trigger: { enum: ["Join", "NativeOnboarding"], type: "string" },
									challenge: {
										enum: ["Button", "Emoji", "Question", "Captcha", "Trust"],
										type: "string",
									},
									question: {
										anyOf: [
											{ type: "string", maxLength: 1000 },
											{ type: "null" },
										],
									},
									answers: {
										type: "array",
										items: { type: "string", maxLength: 1000 },
										maxItems: 50,
									},
									maxAttempts: { type: "number" },
									timeLimit: { type: "number" },
									roleId: { anyOf: [{ type: "string" }, { type: "null" }] },
									failureAction: {
										enum: ["None", "Kick", "Timeout"],
										type: "string",
									},
									failureTimeout: {
										anyOf: [{ type: "number" }, { type: "null" }],
									},
								},
							},
						},
						required: ["revision", "stage"],
					},
				},
			},
			description: "Validated by VerificationStagePatchBodySchema.",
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

const AUDITED_FIELDS = [
	"name",
	"enabled",
	"audience",
	"trigger",
	"challenge",
	"question",
	"answers",
	"maxAttempts",
	"timeLimit",
	"roleId",
	"failureAction",
	"failureTimeout",
] as const satisfies readonly (keyof VerificationStage)[];

/**
 * `PATCH /api/guilds/:guild/verification/stages/:stage`: edits a stage. The
 * body has the fields that change and the revision the page read; the stage
 * they make with the others is checked whole. Answers the stages;
 * 404 `{ code: "unknown" }`, and the refusals of `POST`. Only a role that
 * differs from the stored one is checked, so a role that WolfStar can no
 * longer give does not keep the stage from being renamed or switched off.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<VerificationStagesState> => {
		const { guild } = useManagedGuild(event);
		const stageId = readVerificationRowParam(event, "stage");
		const body = parseVerificationInput(
			VerificationStagePatchBodySchema,
			await readBody(event),
		);

		const facts = await fetchVerificationDiscordFacts(guild);

		const { before, after } = unwrapVerificationChange(
			await updateVerificationStage(
				verificationStageStore,
				guild.id,
				body.revision,
				stageId,
				body.stage,
				{
					canGiveRole: (roleId) => canGiveVerificationRole(facts, roleId),
					captchaAvailable: isVerificationCaptchaAvailable(),
				},
			),
		);

		const changed = AUDITED_FIELDS.filter((key) => !isDeepEqual(before[key], after[key]));
		if (changed.length > 0) {
			const pick = (stage: VerificationStage) =>
				Object.fromEntries(changed.map((key) => [key, stage[key]]));
			auditVerificationStageChange(event, pick(before), pick(after), before.name);
		}

		return readVerificationStagesState(verificationStageStore, guild, { facts });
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

import type { VerificationStagesState } from "#shared/utils/verification-stages";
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
} from "#server/utils/verification/route";
import { createVerificationStage } from "#server/utils/verification/stages";
import {
	auditVerificationStageChange,
	readVerificationStagesState,
	throwVerificationRoleFailure,
	unwrapVerificationChange,
} from "#server/utils/verification/stages-route";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { VerificationStageCreateBodySchema } from "#shared/schemas/verification-stages";
import { defineRouteMeta } from "nitro";
import { readBody } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "postGuildsGuildVerificationStages",
		description:
			'`POST /api/guilds/:guild/verification/stages`: creates a stage after the ones the guild has. The body carries the stage and the revision the page read; the fields the stage leaves out take the bot\'s defaults. Answers 201 with the stages; 400 `{ code: "stage", problem }` for a stage the bot could not run, `{ code: "invalid", errors }` for a field of the wrong type and `{ code: "limit" }` past 6 stages; 409 `{ code: "nameTaken" }` for a name another stage has, whatever its case, and `{ code: "conflict" }` when the verification changed since that revision; 422 `{ code: "role" }` for a role WolfStar cannot give.',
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
									enabled: { type: "boolean", default: true },
									audience: {
										enum: ["Everyone", "Flagged"],
										type: "string",
										default: "Everyone",
									},
									trigger: {
										enum: ["Join", "NativeOnboarding"],
										type: "string",
										default: "Join",
									},
									challenge: {
										enum: ["Button", "Emoji", "Question", "Captcha", "Trust"],
										type: "string",
										default: "Button",
									},
									question: {
										anyOf: [
											{ type: "string", maxLength: 1000 },
											{ type: "null" },
										],
										default: null,
									},
									answers: {
										type: "array",
										items: { type: "string", maxLength: 1000 },
										maxItems: 50,
										default: [],
									},
									maxAttempts: { type: "number", default: 3 },
									timeLimit: { type: "number", default: 600 },
									roleId: {
										anyOf: [{ type: "string" }, { type: "null" }],
										default: null,
									},
									failureAction: {
										enum: ["None", "Kick", "Timeout"],
										type: "string",
										default: "None",
									},
									failureTimeout: {
										anyOf: [{ type: "number" }, { type: "null" }],
										default: null,
									},
								},
								required: ["name"],
							},
						},
						required: ["revision", "stage"],
					},
				},
			},
			description: "Validated by VerificationStageCreateBodySchema.",
		},
		responses: {
			"201": {
				description: "Created",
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
 * `POST /api/guilds/:guild/verification/stages`: creates a stage after the ones
 * the guild has. The body carries the stage and the revision the page read;
 * the fields the stage leaves out take the bot's defaults. Answers 201 with
 * the stages; 400 `{ code: "stage", problem }` for a stage the bot
 * could not run, `{ code: "invalid", errors }` for a field of the wrong type
 * and `{ code: "limit" }` past 6 stages; 409 `{ code: "nameTaken" }` for a
 * name another stage has, whatever its case, and `{ code: "conflict" }` when
 * the verification changed since that revision; 422 `{ code: "role" }` for a
 * role WolfStar cannot give.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<VerificationStagesState> => {
		const { guild } = useManagedGuild(event);
		const body = parseVerificationInput(
			VerificationStageCreateBodySchema,
			await readBody(event),
		);

		const facts = await fetchVerificationDiscordFacts(guild);
		if (body.stage.roleId !== null && !canGiveVerificationRole(facts, body.stage.roleId)) {
			throwVerificationRoleFailure();
		}

		const stage = unwrapVerificationChange(
			await createVerificationStage(
				verificationStageStore,
				guild.id,
				body.revision,
				body.stage,
				{
					captchaAvailable: isVerificationCaptchaAvailable(),
				},
			),
		);

		auditVerificationStageChange(event, null, stage, stage.name);
		event.res.status = 201;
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

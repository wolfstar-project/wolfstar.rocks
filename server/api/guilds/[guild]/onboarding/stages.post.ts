import type { OnboardingState } from "#shared/utils/onboarding";
import { onboardingStore } from "#server/database/settings/onboarding/store";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { isOnboardingCaptchaAvailable } from "#server/utils/onboarding/captcha";
import {
	canGiveOnboardingRole,
	fetchOnboardingDiscordFacts,
} from "#server/utils/onboarding/discord";
import {
	auditOnboardingStageChange,
	authorizeOnboardingManager,
	parseOnboardingInput,
	readOnboardingState,
	throwOnboardingRoleFailure,
	unwrapOnboardingChange,
} from "#server/utils/onboarding/route";
import { createOnboardingStage } from "#server/utils/onboarding/stages";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { OnboardingStageCreateBodySchema } from "#shared/schemas/onboarding";
import { defineRouteMeta } from "nitro";
import { readBody, setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "postGuildsGuildOnboardingStages",
		description:
			'`POST /api/guilds/:guild/onboarding/stages`: creates a stage after the ones the guild has. The body carries the stage and the revision the page read; the fields the stage leaves out take the bot\'s defaults. Answers 201 with the whole onboarding; 400 `{ code: "stage", problem }` for a stage the bot could not run, `{ code: "invalid", errors }` for a field of the wrong type and `{ code: "limit" }` past 5 stages; 409 `{ code: "nameTaken" }` for a name another stage has, whatever its case, and `{ code: "conflict" }` when the onboarding changed since that revision; 422 `{ code: "role" }` for a role WolfStar cannot give.',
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
									trigger: {
										enum: ["Join", "NativeOnboarding"],
										type: "string",
										default: "Join",
									},
									challenge: {
										enum: ["Button", "Emoji", "Question", "Captcha"],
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
			description: "Validated by OnboardingStageCreateBodySchema.",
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
								enabled: { type: "boolean" },
								logChannelId: { anyOf: [{ type: "null" }, { type: "string" }] },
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
 * `POST /api/guilds/:guild/onboarding/stages`: creates a stage after the ones
 * the guild has. The body carries the stage and the revision the page read;
 * the fields the stage leaves out take the bot's defaults. Answers 201 with
 * the whole onboarding; 400 `{ code: "stage", problem }` for a stage the bot
 * could not run, `{ code: "invalid", errors }` for a field of the wrong type
 * and `{ code: "limit" }` past 5 stages; 409 `{ code: "nameTaken" }` for a
 * name another stage has, whatever its case, and `{ code: "conflict" }` when
 * the onboarding changed since that revision; 422 `{ code: "role" }` for a
 * role WolfStar cannot give.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<OnboardingState> => {
		const { guild } = useManagedGuild(event);
		const body = parseOnboardingInput(OnboardingStageCreateBodySchema, await readBody(event));

		const facts = await fetchOnboardingDiscordFacts(guild);
		if (body.stage.roleId !== null && !canGiveOnboardingRole(facts, body.stage.roleId)) {
			throwOnboardingRoleFailure();
		}

		const stage = unwrapOnboardingChange(
			await createOnboardingStage(onboardingStore, guild.id, body.revision, body.stage, {
				captchaAvailable: isOnboardingCaptchaAvailable(),
			}),
		);

		auditOnboardingStageChange(event, null, stage, stage.name);
		setResponseStatus(event, 201);
		return readOnboardingState(onboardingStore, guild, { facts });
	},
	{
		auth: true,
		authorize: authorizeOnboardingManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(1) },
	},
);

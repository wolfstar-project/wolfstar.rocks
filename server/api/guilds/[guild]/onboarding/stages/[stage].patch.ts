import type { OnboardingStage, OnboardingState } from "#shared/utils/onboarding";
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
	readOnboardingStageParam,
	readOnboardingState,
	unwrapOnboardingChange,
} from "#server/utils/onboarding/route";
import { updateOnboardingStage } from "#server/utils/onboarding/stages";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { OnboardingStagePatchBodySchema } from "#shared/schemas/onboarding";
import { isDeepEqual } from "#shared/utils/isDeepEqual";
import { defineRouteMeta } from "nitro";
import { readBody } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "patchGuildsGuildOnboardingStagesStage",
		description:
			'`PATCH /api/guilds/:guild/onboarding/stages/:stage`: edits a stage. The body has the fields that change and the revision the page read; the stage they make with the others is checked whole. Answers the whole onboarding; 404 `{ code: "unknown" }`, and the refusals of `POST`. Only a role that differs from the stored one is checked, so a role that WolfStar can no longer give does not keep the stage from being renamed or switched off.',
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
									trigger: { enum: ["Join", "NativeOnboarding"], type: "string" },
									challenge: {
										enum: ["Button", "Emoji", "Question", "Captcha"],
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
			description: "Validated by OnboardingStagePatchBodySchema.",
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

const AUDITED_FIELDS = [
	"name",
	"enabled",
	"trigger",
	"challenge",
	"question",
	"answers",
	"maxAttempts",
	"timeLimit",
	"roleId",
	"failureAction",
	"failureTimeout",
] as const satisfies readonly (keyof OnboardingStage)[];

/**
 * `PATCH /api/guilds/:guild/onboarding/stages/:stage`: edits a stage. The
 * body has the fields that change and the revision the page read; the stage
 * they make with the others is checked whole. Answers the whole onboarding;
 * 404 `{ code: "unknown" }`, and the refusals of `POST`. Only a role that
 * differs from the stored one is checked, so a role that WolfStar can no
 * longer give does not keep the stage from being renamed or switched off.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<OnboardingState> => {
		const { guild } = useManagedGuild(event);
		const stageId = readOnboardingStageParam(event);
		const body = parseOnboardingInput(OnboardingStagePatchBodySchema, await readBody(event));

		const facts = await fetchOnboardingDiscordFacts(guild);

		const { before, after } = unwrapOnboardingChange(
			await updateOnboardingStage(
				onboardingStore,
				guild.id,
				body.revision,
				stageId,
				body.stage,
				{
					canGiveRole: (roleId) => canGiveOnboardingRole(facts, roleId),
					captchaAvailable: isOnboardingCaptchaAvailable(),
				},
			),
		);

		const changed = AUDITED_FIELDS.filter((key) => !isDeepEqual(before[key], after[key]));
		if (changed.length > 0) {
			const pick = (stage: OnboardingStage) =>
				Object.fromEntries(changed.map((key) => [key, stage[key]]));
			auditOnboardingStageChange(event, pick(before), pick(after), before.name);
		}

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

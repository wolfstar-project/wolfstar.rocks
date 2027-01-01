import type { VerificationStage, VerificationStagesState } from "#shared/utils/verification-stages";

/** A stage the bot can run, with the fields a test cares about set over it. */
export function createMockVerificationStage(
	overrides: Partial<VerificationStage> = {},
): VerificationStage {
	return {
		answers: [],
		audience: "Everyone",
		challenge: "Emoji",
		createdAt: 0,
		enabled: true,
		failureAction: "None",
		failureTimeout: null,
		id: "1",
		maxAttempts: 3,
		name: "Are you human?",
		position: 0,
		question: null,
		roleId: null,
		timeLimit: 600,
		trigger: "Join",
		...overrides,
	};
}

/** The verification of a guild with nothing blocked, with the fields a test cares about set over it. */
export function createMockVerificationStagesState(
	overrides: Partial<VerificationStagesState> = {},
): VerificationStagesState {
	return {
		blockers: [],
		captchaAvailable: false,
		messageChannelId: null,
		revision: 1,
		stages: [],
		week: { failed: 0, passed: 0, waiting: 0 },
		weekByStage: {},
		...overrides,
	};
}

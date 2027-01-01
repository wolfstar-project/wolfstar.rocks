import type { VerificationStage } from "#shared/utils/verification-stages";
import {
	canStartStage,
	getCurrentStage,
	getStageDeadline,
	hasFailedStage,
	isOfCurrentStay,
} from "#server/utils/verification/flow";
import { describe, expect, it } from "vitest";

function makeStage(overrides: Partial<VerificationStage> = {}): VerificationStage {
	return {
		answers: [],
		audience: "Everyone",
		challenge: "Button",
		createdAt: 0,
		enabled: true,
		failureAction: "None",
		failureTimeout: null,
		id: "1",
		maxAttempts: 3,
		name: "Quick check",
		position: 0,
		question: null,
		roleId: null,
		timeLimit: 600,
		trigger: "Join",
		...overrides,
	};
}

describe("getCurrentStage", () => {
	const stages = [
		makeStage({ id: "3", position: 2 }),
		makeStage({ audience: "Flagged", id: "1", position: 0 }),
		makeStage({ id: "2", position: 1 }),
	];
	const row = {
		flagged: true,
		passedStages: [] as Array<string>,
		stageId: null as string | null,
	};

	it("keeps a member on the stage they are on", () => {
		expect(getCurrentStage(stages, { ...row, stageId: "2" })?.id).toBe("2");
	});

	it("goes to the first stage they did not pass, by position", () => {
		expect(getCurrentStage(stages, row)?.id).toBe("1");
		expect(getCurrentStage(stages, { ...row, passedStages: ["1"], stageId: "1" })?.id).toBe(
			"2",
		);
	});

	it("skips the stages for the flagged members for the others", () => {
		expect(getCurrentStage(stages, { ...row, flagged: false })?.id).toBe("2");
	});

	it("leaves a stage that was turned off under them", () => {
		const off = stages.map((stage) =>
			stage.id === "2" ? { ...stage, enabled: false } : stage,
		);

		expect(getCurrentStage(off, { ...row, passedStages: ["1"], stageId: "2" })?.id).toBe("3");
	});

	it("has none once every stage is passed", () => {
		expect(getCurrentStage(stages, { ...row, passedStages: ["1", "2", "3"] })).toBeNull();
	});
});

describe("the stay of a row", () => {
	it("is the current one from the join on, within the clocks' difference", () => {
		expect(isOfCurrentStay({ createdAt: 10_000 }, 9000)).toBe(true);
		expect(isOfCurrentStay({ createdAt: 10_000 }, 12_000)).toBe(true);
		expect(isOfCurrentStay({ createdAt: 10_000 }, 12_001)).toBe(false);
		expect(isOfCurrentStay({ createdAt: 10_000 }, null)).toBe(true);
	});
});

describe("when a stage starts and ends", () => {
	it("starts a stage after Discord's onboarding only once it is completed", () => {
		const native = makeStage({ trigger: "NativeOnboarding" });

		expect(canStartStage(makeStage(), false)).toBe(true);
		expect(canStartStage(native, false)).toBe(false);
		expect(canStartStage(native, true)).toBe(true);
	});

	it("has a deadline only once it started, and with a time limit", () => {
		expect(getStageDeadline(makeStage(), { stageStartedAt: 1000 })).toBe(601_000);
		expect(getStageDeadline(makeStage(), { stageStartedAt: null })).toBeNull();
		expect(getStageDeadline(makeStage({ timeLimit: 0 }), { stageStartedAt: 1000 })).toBeNull();
	});

	it("is failed with no attempt left, or from the deadline on", () => {
		const stage = makeStage();

		expect(hasFailedStage(stage, { attempts: 2, stageStartedAt: 0 }, 599_999)).toBe(false);
		expect(hasFailedStage(stage, { attempts: 2, stageStartedAt: 0 }, 600_000)).toBe(true);
		expect(hasFailedStage(stage, { attempts: 3, stageStartedAt: 0 }, 0)).toBe(true);
	});
});

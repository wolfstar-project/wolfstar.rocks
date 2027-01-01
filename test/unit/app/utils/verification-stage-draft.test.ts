import type { VerificationStageInput } from "#shared/utils/verification-stages";
import { describe, expect, it } from "vitest";
import {
	addVerificationAnswer,
	createVerificationStageDraft,
	moveVerificationStage,
	verificationStageDraftToInput,
	verificationStageToDraft,
	removeVerificationAnswer,
} from "~/utils/verification-stage-draft";

function makeInput(overrides: Partial<VerificationStageInput> = {}): VerificationStageInput {
	return {
		answers: [],
		audience: "Everyone",
		challenge: "Button",
		enabled: true,
		failureAction: "None",
		failureTimeout: null,
		maxAttempts: 3,
		name: "Quick check",
		question: null,
		roleId: null,
		timeLimit: 600,
		trigger: "Join",
		...overrides,
	};
}

describe("verificationStageDraftToInput", () => {
	it("sends a new stage as a button with three attempts and ten minutes", () => {
		const input = verificationStageDraftToInput({
			...createVerificationStageDraft(),
			name: "Quick check",
		});

		expect(input).toStrictEqual(makeInput());
	});

	it("sends the durations in whole seconds", () => {
		const input = verificationStageDraftToInput({
			...createVerificationStageDraft(),
			failureAction: "Timeout",
			failureTimeout: 3_600_000,
			timeLimit: 90_000,
		});

		expect(input.timeLimit).toBe(90);
		expect(input.failureTimeout).toBe(3600);
	});

	it("leaves out the question of a stage that asks none, and the length of a timeout it does not give", () => {
		const input = verificationStageDraftToInput({
			...createVerificationStageDraft(),
			answers: ["yes"],
			challenge: "Emoji",
			failureAction: "Kick",
			question: "Typed before the challenge changed",
		});

		expect(input.question).toBeNull();
		expect(input.answers).toStrictEqual([]);
		expect(input.failureTimeout).toBeNull();
	});
});

describe("verificationStageToDraft", () => {
	it("gives back the stage it was made from", () => {
		const stage = makeInput({
			answers: ["yes", "I agree"],
			audience: "Flagged",
			challenge: "Question",
			failureAction: "Timeout",
			failureTimeout: 1200,
			question: "Did you read the rules?",
			roleId: "200",
			timeLimit: 0,
			trigger: "NativeOnboarding",
		});

		expect(verificationStageDraftToInput(verificationStageToDraft(stage))).toStrictEqual(stage);
	});

	it("keeps one answer field to type in for a stage with no answer", () => {
		expect(verificationStageToDraft(makeInput()).answers).toStrictEqual([""]);
	});
});

describe("the answers of a draft", () => {
	it("adds an answer field up to five", () => {
		let draft = createVerificationStageDraft();
		for (let count = 0; count < 10; count++) draft = addVerificationAnswer(draft);

		expect(draft.answers).toHaveLength(5);
	});

	it("removes the answer at a place, and keeps the last field", () => {
		const draft = { ...createVerificationStageDraft(), answers: ["a", "b", "c"] };

		expect(removeVerificationAnswer(draft, 1).answers).toStrictEqual(["a", "c"]);
		expect(removeVerificationAnswer({ ...draft, answers: ["a"] }, 0).answers).toStrictEqual([
			"",
		]);
	});
});

describe("moveVerificationStage", () => {
	const ids = ["1", "2", "3"];

	it("swaps a stage with the one before or after it", () => {
		expect(moveVerificationStage(ids, 1, -1)).toStrictEqual(["2", "1", "3"]);
		expect(moveVerificationStage(ids, 1, 1)).toStrictEqual(["1", "3", "2"]);
	});

	it("moves nothing past an end of the sequence", () => {
		expect(moveVerificationStage(ids, 0, -1)).toBeNull();
		expect(moveVerificationStage(ids, 2, 1)).toBeNull();
	});
});

import type {
	VerificationReadinessInput,
	VerificationStage,
	VerificationStageInput,
	VerificationStageProblem,
} from "#shared/utils/verification-stages";
import {
	blockedVerificationStageIds,
	verificationReadiness,
	verificationVerdict,
	hasFlaggedStage,
	parseVerificationStage,
} from "#shared/utils/verification-stages";
import { describe, expect, it } from "vitest";

function makeInput(overrides: Partial<VerificationStageInput> = {}): VerificationStageInput {
	return {
		answers: [],
		audience: "Everyone",
		challenge: "Button",
		enabled: true,
		failureAction: "None",
		failureTimeout: null,
		maxAttempts: 3,
		name: "Are you human?",
		question: null,
		roleId: null,
		timeLimit: 600,
		trigger: "Join",
		...overrides,
	};
}

function makeStage(overrides: Partial<VerificationStage> = {}): VerificationStage {
	return { ...makeInput(), createdAt: 0, id: "1", position: 0, ...overrides };
}

function makeReadiness(
	overrides: Partial<VerificationReadinessInput> = {},
): VerificationReadinessInput {
	return {
		bot: {
			highestRolePosition: 10,
			kickMembers: true,
			manageRoles: true,
			moderateMembers: true,
		},
		captchaAvailable: true,
		community: true,
		flags: false,
		logChannel: null,
		message: "Button",
		nativeOnboarding: true,
		pendingRoleId: null,
		roles: [{ id: "200", managed: false, position: 5 }],
		stages: [makeStage()],
		verifiedRoleId: null,
		...overrides,
	};
}

describe("parseVerificationStage", () => {
	it("trims the name and keeps a stage the bot can run", () => {
		const result = parseVerificationStage(makeInput({ name: "  Quick check  " }));

		expect(result).toStrictEqual({ ok: true, value: makeInput({ name: "Quick check" }) });
	});

	it.each<[string, Partial<VerificationStageInput>, VerificationStageProblem]>([
		["an empty name", { name: "   " }, "name"],
		["a name past 32 characters", { name: "x".repeat(33) }, "name"],
		["the captcha, when the site cannot check one", { challenge: "Captcha" }, "captcha"],
		["a question with no text", { challenge: "Question", answers: ["yes"] }, "question"],
		[
			"a question past 200 characters",
			{ challenge: "Question", question: "x".repeat(201), answers: ["yes"] },
			"question",
		],
		["a question with no answer", { challenge: "Question", question: "Ready?" }, "answers"],
		[
			"a question with only blank answers",
			{ challenge: "Question", question: "Ready?", answers: ["  ", ""] },
			"answers",
		],
		[
			"an answer past 100 characters",
			{ challenge: "Question", question: "Ready?", answers: ["x".repeat(101)] },
			"answers",
		],
		[
			"more than 5 answers",
			{ challenge: "Question", question: "Ready?", answers: ["a", "b", "c", "d", "e", "f"] },
			"answers",
		],
		["no attempt", { maxAttempts: 0 }, "attempts"],
		["more than 5 attempts", { maxAttempts: 6 }, "attempts"],
		["half an attempt", { maxAttempts: 1.5 }, "attempts"],
		["a time limit under a minute", { timeLimit: 30 }, "timeLimit"],
		["a time limit past a week", { timeLimit: 604_801 }, "timeLimit"],
		["a timeout with no duration", { failureAction: "Timeout" }, "failureTimeout"],
		[
			"a timeout past 28 days",
			{ failureAction: "Timeout", failureTimeout: 2_419_201 },
			"failureTimeout",
		],
	])("refuses %s", (_label, overrides, problem) => {
		expect(parseVerificationStage(makeInput(overrides))).toStrictEqual({ ok: false, problem });
	});

	it("keeps the captcha of a stage that already has it", () => {
		const stage = makeInput({ challenge: "Captcha", enabled: false });

		expect(parseVerificationStage(stage, { keepsCaptcha: true })).toStrictEqual({
			ok: true,
			value: stage,
		});
	});

	it("gives a stage the captcha when the site checks one", () => {
		const stage = makeInput({ challenge: "Captcha" });

		expect(parseVerificationStage(stage, { captchaAvailable: true })).toStrictEqual({
			ok: true,
			value: stage,
		});
	});

	it("gives a server one trust check", () => {
		const stage = makeInput({ audience: "Flagged", challenge: "Trust" });

		expect(parseVerificationStage(stage)).toStrictEqual({ ok: true, value: stage });
		expect(parseVerificationStage(stage, { trustTaken: true })).toStrictEqual({
			ok: false,
			problem: "trustTaken",
		});
	});

	it("refuses a timeout for the trust check", () => {
		const stage = makeInput({
			challenge: "Trust",
			failureAction: "Timeout",
			failureTimeout: 600,
		});

		expect(parseVerificationStage(stage)).toStrictEqual({
			ok: false,
			problem: "trustTimeout",
		});
	});

	it("accepts no time limit", () => {
		expect(parseVerificationStage(makeInput({ timeLimit: 0 })).ok).toBe(true);
	});

	it("trims the answers and drops the blank and repeated ones, whatever the case", () => {
		const result = parseVerificationStage(
			makeInput({
				answers: [" Yes ", "yes", "", "I agree"],
				challenge: "Question",
				question: "  Did you read the rules? ",
			}),
		);

		expect(result).toStrictEqual({
			ok: true,
			value: makeInput({
				answers: ["Yes", "I agree"],
				challenge: "Question",
				question: "Did you read the rules?",
			}),
		});
	});

	it("drops the question of a stage that asks none", () => {
		const result = parseVerificationStage(
			makeInput({ answers: ["yes"], challenge: "Emoji", question: "Left over" }),
		);

		expect(result).toStrictEqual({ ok: true, value: makeInput({ challenge: "Emoji" }) });
	});

	it("drops the timeout's duration of a stage that does not time out", () => {
		const result = parseVerificationStage(
			makeInput({ failureAction: "Kick", failureTimeout: 600 }),
		);

		expect(result).toStrictEqual({ ok: true, value: makeInput({ failureAction: "Kick" }) });
	});
});

describe("verificationReadiness", () => {
	it("finds nothing blocked when the server and the bot have what the stages need", () => {
		expect(verificationReadiness(makeReadiness())).toStrictEqual([]);
	});

	it("ignores a stage that is off", () => {
		const blockers = verificationReadiness(
			makeReadiness({
				community: false,
				stages: [makeStage({ enabled: false, trigger: "NativeOnboarding" })],
			}),
		);

		expect(blockers).toStrictEqual([]);
	});

	it("asks for the verification message once a stage is on", () => {
		expect(verificationReadiness(makeReadiness({ message: "None" }))).toStrictEqual([
			{ code: "noVerificationMessage" },
		]);
	});

	it("asks for a new message only for the stages a link does not reach", () => {
		const stages = [
			makeStage({ challenge: "Trust", id: "1" }),
			makeStage({ challenge: "Captcha", id: "2" }),
			makeStage({ challenge: "Emoji", id: "3" }),
		];

		expect(verificationReadiness(makeReadiness({ message: "Link", stages }))).toStrictEqual([
			{ code: "oldVerificationMessage", stageIds: ["3"] },
		]);
		expect(
			verificationReadiness(makeReadiness({ message: "Link", stages: stages.slice(0, 2) })),
		).toStrictEqual([]);
	});

	describe("with a rule that flags members", () => {
		const flagged = makeStage({ audience: "Flagged", id: "1" });

		it("asks for a stage that holds them", () => {
			expect(verificationReadiness(makeReadiness({ flags: true }))).toStrictEqual([
				{ code: "noFlaggedStage" },
			]);
			expect(
				verificationReadiness(makeReadiness({ flags: true, stages: [flagged] })),
			).toStrictEqual([]);
		});

		it("refuses one role for both, and a role the bot cannot give", () => {
			const input = { flags: true, stages: [flagged] };

			expect(
				verificationReadiness(
					makeReadiness({ ...input, pendingRoleId: "200", verifiedRoleId: "200" }),
				),
			).toStrictEqual([{ code: "sameRoles" }]);
			expect(
				verificationReadiness(
					makeReadiness({ ...input, pendingRoleId: "999", verifiedRoleId: "200" }),
				),
			).toStrictEqual([{ code: "flaggedRole", role: "pending" }]);
		});

		it("says nothing of their roles while no rule flags", () => {
			expect(verificationReadiness(makeReadiness({ pendingRoleId: "999" }))).toStrictEqual(
				[],
			);
		});
	});

	it("names the stages that wait for Discord's onboarding in a server with no Community", () => {
		const blockers = verificationReadiness(
			makeReadiness({
				community: false,
				nativeOnboarding: false,
				stages: [
					makeStage({ id: "1" }),
					makeStage({ id: "2", trigger: "NativeOnboarding" }),
					makeStage({ id: "3", trigger: "NativeOnboarding" }),
				],
			}),
		);

		// One step at a time: Discord's onboarding cannot be on before Community is.
		expect(blockers).toStrictEqual([{ code: "communityOff", stageIds: ["2", "3"] }]);
	});

	it("names the stages that wait for Discord's onboarding while it is off", () => {
		const blockers = verificationReadiness(
			makeReadiness({
				nativeOnboarding: false,
				stages: [makeStage({ id: "2", trigger: "NativeOnboarding" })],
			}),
		);

		expect(blockers).toStrictEqual([{ code: "nativeOnboardingOff", stageIds: ["2"] }]);
	});

	it("names each permission the bot lacks, with the stages that need it", () => {
		const blockers = verificationReadiness(
			makeReadiness({
				bot: {
					highestRolePosition: 10,
					kickMembers: false,
					manageRoles: false,
					moderateMembers: false,
				},
				stages: [
					makeStage({ id: "1", roleId: "200" }),
					makeStage({ failureAction: "Kick", id: "2" }),
					makeStage({ failureAction: "Timeout", failureTimeout: 600, id: "3" }),
				],
			}),
		);

		expect(blockers).toStrictEqual([
			{ code: "missingPermission", permission: "ManageRoles", stageIds: ["1"] },
			{ code: "missingPermission", permission: "KickMembers", stageIds: ["2"] },
			{ code: "missingPermission", permission: "ModerateMembers", stageIds: ["3"] },
		]);
	});

	it("tells a role that is gone from a role the bot cannot give", () => {
		const blockers = verificationReadiness(
			makeReadiness({
				roles: [
					{ id: "200", managed: false, position: 10 },
					{ id: "300", managed: true, position: 2 },
				],
				stages: [
					makeStage({ id: "1", roleId: "999" }),
					makeStage({ id: "2", roleId: "200" }),
					makeStage({ id: "3", roleId: "300" }),
				],
			}),
		);

		expect(blockers).toStrictEqual([
			{ code: "roleMissing", stageId: "1" },
			{ code: "roleUnmanageable", roleId: "200", stageId: "2" },
			{ code: "roleUnmanageable", roleId: "300", stageId: "3" },
		]);
	});

	it("names a stage with the captcha when the site cannot check one", () => {
		const stages = [makeStage({ challenge: "Captcha", id: "4" })];

		expect(
			verificationReadiness(makeReadiness({ captchaAvailable: false, stages })),
		).toStrictEqual([{ code: "captchaUnavailable", stageIds: ["4"] }]);
		expect(verificationReadiness(makeReadiness({ stages }))).toStrictEqual([]);
	});

	it("reports the log channel even when no stage is on", () => {
		const gone = verificationReadiness(
			makeReadiness({ logChannel: { found: false }, stages: [] }),
		);
		const locked = verificationReadiness(
			makeReadiness({
				logChannel: {
					channelId: "500",
					found: true,
					missing: ["SendMessages", "EmbedLinks"],
				},
				stages: [],
			}),
		);

		expect(gone).toStrictEqual([{ code: "logChannelMissing" }]);
		expect(locked).toStrictEqual([
			{
				channelId: "500",
				code: "logPermissions",
				missing: ["SendMessages", "EmbedLinks"],
			},
		]);
	});
});

describe("blockedVerificationStageIds", () => {
	const stages = [
		makeStage({ id: "1" }),
		makeStage({ id: "2" }),
		makeStage({ enabled: false, id: "3" }),
	];

	it("blocks the stages a blocker names", () => {
		const blocked = blockedVerificationStageIds(
			[
				{ code: "communityOff", stageIds: ["2"] },
				{ code: "roleMissing", stageId: "1" },
			],
			stages,
		);

		expect([...blocked].toSorted()).toStrictEqual(["1", "2"]);
	});

	it("blocks every stage that is on while there is no verification message", () => {
		const blocked = blockedVerificationStageIds([{ code: "noVerificationMessage" }], stages);

		expect([...blocked].toSorted()).toStrictEqual(["1", "2"]);
	});

	it("blocks no stage for a problem of the log channel", () => {
		const blocked = blockedVerificationStageIds(
			[{ channelId: "500", code: "logPermissions", missing: ["SendMessages"] }],
			stages,
		);

		expect(blocked.size).toBe(0);
	});
});

describe("verificationVerdict", () => {
	const stages = [makeStage({ id: "1" }), makeStage({ id: "2" })];

	it("says the module is off before anything else", () => {
		const verdict = verificationVerdict({
			blockers: [{ code: "noVerificationMessage" }],
			enabled: false,
			stages,
		});

		expect(verdict).toStrictEqual({ kind: "off" });
	});

	it("says no stage is on", () => {
		const verdict = verificationVerdict({
			blockers: [],
			enabled: true,
			stages: [makeStage({ enabled: false })],
		});

		expect(verdict).toStrictEqual({ kind: "empty" });
	});

	it("counts the blocked stages", () => {
		const verdict = verificationVerdict({
			blockers: [{ code: "roleMissing", stageId: "2" }],
			enabled: true,
			stages,
		});

		expect(verdict).toStrictEqual({ kind: "blocked", stages: 1 });
	});

	it("asks for attention when the flagged members are not held", () => {
		const verdict = verificationVerdict({
			blockers: [{ code: "noFlaggedStage" }],
			enabled: true,
			stages,
		});

		expect(verdict).toStrictEqual({ kind: "attention" });
	});

	it("says ready when only the log channel has a problem", () => {
		const verdict = verificationVerdict({
			blockers: [{ code: "logChannelMissing" }],
			enabled: true,
			stages,
		});

		expect(verdict).toStrictEqual({ kind: "ready" });
	});
});

describe("hasFlaggedStage", () => {
	it("counts only a stage that is on and for the flagged members", () => {
		expect(hasFlaggedStage([makeStage({ audience: "Flagged" })])).toBe(true);
		expect(hasFlaggedStage([makeStage({ audience: "Flagged", enabled: false })])).toBe(false);
		expect(hasFlaggedStage([makeStage()])).toBe(false);
	});
});

import type { VerificationStage } from "#shared/utils/verification-stages";
import { describe, expect, it } from "vitest";
import {
	formatVerificationDuration,
	verificationBlockerLine,
	verificationStageChips,
	verificationVerdictHint,
	verificationStageWriteErrorMessage,
	readVerificationStageWriteError,
	type VerificationStageNames,
	type VerificationStageText,
} from "~/utils/verification-stages";
import guilds from "../../../../i18n/locales/en/guilds.json";

// The English source, read the way the app's `ts` and `tc` read it: `{name}`
// is replaced, and a `zero | one | other` string is picked by its count.
function lookup(key: string): string {
	let node: unknown = guilds;
	for (const part of key.split(".")) {
		node = (node as Record<string, unknown> | undefined)?.[part];
	}
	if (typeof node !== "string") throw new TypeError(`No English string for ${key}`);
	return node;
}

function interpolate(text: string, params: Record<string, string | number> = {}): string {
	return text.replaceAll(/\{(\w+)\}/g, (match, name: string) =>
		name in params ? String(params[name]) : match,
	);
}

const text: VerificationStageText = {
	list: (items) => new Intl.ListFormat("en", { type: "conjunction" }).format(items),
	tc: (key, params) => {
		const values = typeof params === "number" ? { count: params } : params;
		const count = Number(values.count);
		const forms = lookup(key).split(" | ");
		const form = forms.length === 3 ? forms[count === 0 ? 0 : count === 1 ? 1 : 2] : forms[0];
		return interpolate(form ?? "", values);
	},
	ts: (key, params) => interpolate(lookup(key), params),
};

const names: VerificationStageNames = {
	channel: (id) => (id === "300" ? "mod-log" : null),
	role: (id) => (id === "200" ? "Member" : null),
};

function makeStage(overrides: Partial<VerificationStage> = {}): VerificationStage {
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

const stages = [
	makeStage({ id: "1", name: "Are you human?" }),
	makeStage({ id: "2", name: "Server rules" }),
	makeStage({ id: "3", name: "Quick check" }),
];

describe("formatVerificationDuration", () => {
	it.each([
		[60, "1 min"],
		[600, "10 min"],
		[3600, "1 h"],
		[7200, "2 h"],
		[5400, "90 min"],
		[86_400, "1 day"],
		[2_419_200, "28 days"],
	])("writes %i seconds as %s", (seconds, expected) => {
		expect(formatVerificationDuration(seconds, text)).toBe(expected);
	});
});

describe("verificationStageChips", () => {
	it("tags for whom, when, what, the role and what a failure costs", () => {
		const chips = verificationStageChips(
			makeStage({ failureAction: "Kick", roleId: "200" }),
			text,
			names,
		);

		expect(chips).toStrictEqual([
			{ text: "Everyone", tone: "neutral" },
			{ text: "On join", tone: "neutral" },
			{ text: "Emoji", tone: "neutral" },
			{ text: "Gives @Member", tone: "neutral" },
			{ text: "Kick on failure", tone: "error" },
		]);
	});

	it("leaves the role out of a stage that gives none, and writes a timeout's duration", () => {
		const chips = verificationStageChips(
			makeStage({
				audience: "Flagged",
				challenge: "Question",
				failureAction: "Timeout",
				failureTimeout: 600,
				trigger: "NativeOnboarding",
			}),
			text,
			names,
		);

		expect(chips).toStrictEqual([
			{ text: "Flagged members", tone: "warning" },
			{ text: "After Discord's onboarding", tone: "neutral" },
			{ text: "Question", tone: "neutral" },
			{ text: "Timeout 10 min on failure", tone: "warning" },
		]);
	});

	it("says a role is deleted when the server no longer has it", () => {
		const chips = verificationStageChips(makeStage({ roleId: "999" }), text, names);

		expect(chips.map((chip) => chip.text)).toContain("Gives @deleted role");
	});
});

describe("verificationBlockerLine", () => {
	it("names one stage by its place and its name", () => {
		const line = verificationBlockerLine(
			{ code: "communityOff", stageIds: ["2"] },
			stages,
			text,
			names,
		);

		expect(line).toStrictEqual({
			fix: "In Discord, open Server Settings, then Enable Community. Then turn on Onboarding there.",
			title: "Stage 2 “Server rules” waits for Discord's onboarding, and this server has no Community.",
		});
	});

	it("names several stages in the order of the sequence", () => {
		const line = verificationBlockerLine(
			{ code: "nativeOnboardingOff", stageIds: ["3", "1"] },
			stages,
			text,
			names,
		);

		expect(line.title).toBe(
			"Stage 1 “Are you human?” and Stage 3 “Quick check” wait for Discord's onboarding, which is off in this server.",
		);
	});

	it("names the permission as Discord's settings do", () => {
		const line = verificationBlockerLine(
			{ code: "missingPermission", permission: "ModerateMembers", stageIds: ["2"] },
			stages,
			text,
			names,
		);

		expect(line).toStrictEqual({
			fix: "In Discord, open Server Settings, then Roles, and give WolfStar's role Timeout Members.",
			title: "WolfStar lacks Timeout Members, which Stage 2 “Server rules” needs.",
		});
	});

	it("names the role the bot cannot give", () => {
		const line = verificationBlockerLine(
			{ code: "roleUnmanageable", roleId: "200", stageId: "1" },
			stages,
			text,
			names,
		);

		expect(line.title).toBe(
			"WolfStar cannot give @Member in Stage 1 “Are you human?”: the role is above its own, or another app manages it.",
		);
		expect(line.fix).toBe(
			"In Discord, move WolfStar's role above @Member, or pick another role for the stage.",
		);
	});

	it("names the log channel and every permission the bot lacks in it", () => {
		const line = verificationBlockerLine(
			{
				channelId: "300",
				code: "logPermissions",
				missing: ["ViewChannel", "SendMessages"],
			},
			stages,
			text,
			names,
		);

		expect(line.title).toBe(
			"WolfStar cannot post in #mod-log: it lacks View Channel and Send Messages.",
		);
	});

	it("asks for the verification message", () => {
		const line = verificationBlockerLine(
			{ code: "noVerificationMessage" },
			stages,
			text,
			names,
		);

		expect(line.title).toBe("WolfStar has no verification message in this server.");
	});

	it("asks to post an old message again for the stages it cannot start", () => {
		const line = verificationBlockerLine(
			{ code: "oldVerificationMessage", stageIds: ["1", "3"] },
			stages,
			text,
			names,
		);

		expect(line.title).toBe(
			"The verification message comes from an older version, and Stage 1 “Are you human?” and Stage 3 “Quick check” need a new one.",
		);
	});

	it.each([
		["pending", "WolfStar cannot give the pending role."],
		["verified", "WolfStar cannot give the verified role."],
	] as const)("names the %s role of the flagged members", (role, title) => {
		const line = verificationBlockerLine({ code: "flaggedRole", role }, stages, text, names);

		expect(line.title).toBe(title);
	});
});

describe("verificationVerdictHint", () => {
	it.each([
		[{ kind: "off" }, "Verification is off. New members get in with no check."],
		[{ kind: "empty" }, "No stage is on. Rules still check the accounts that join."],
		[
			{ kind: "blocked", stages: 1 },
			"1 stage is blocked. Members stop there until it is fixed.",
		],
		[
			{ kind: "blocked", stages: 2 },
			"2 stages are blocked. Members stop there until they are fixed.",
		],
		[
			{ kind: "attention" },
			"WolfStar cannot hold the members a rule flags. See what needs fixing below.",
		],
		[{ kind: "ready" }, "Every stage that is on can run."],
	] as const)("reads %o", (verdict, expected) => {
		expect(verificationVerdictHint(verdict, text)).toBe(expected);
	});
});

function fetchError(data: Record<string, unknown>) {
	return { data: { data }, statusCode: 400 };
}

describe("readVerificationStageWriteError", () => {
	it.each(["conflict", "limit", "nameTaken", "unknown", "invalid", "messageChannel", "role"])(
		"reads the code %s",
		(code) => {
			expect(readVerificationStageWriteError(fetchError({ code }))).toStrictEqual({ code });
		},
	);

	it("reads the problem of a stage the bot could not run", () => {
		const error = readVerificationStageWriteError(
			fetchError({ code: "stage", problem: "answers" }),
		);

		expect(error).toStrictEqual({ code: "stage", problem: "answers" });
	});

	it("reads the permissions the bot lacks in the channel of the message", () => {
		const error = readVerificationStageWriteError(
			fetchError({ code: "messagePermissions", missing: ["SendMessages"] }),
		);

		expect(error).toStrictEqual({ code: "messagePermissions", missing: ["SendMessages"] });
	});

	it.each([
		["a failed connection", new TypeError("Failed to fetch")],
		["a code it does not know", fetchError({ code: "teapot" })],
		["a stage problem it does not know", fetchError({ code: "stage", problem: "colour" })],
		["nothing", null],
	])("reads %s as a generic failure", (_label, error) => {
		expect(readVerificationStageWriteError(error)).toStrictEqual({ code: "generic" });
	});
});

describe("verificationStageWriteErrorMessage", () => {
	it("says the verification message was not posted, and where it failed", () => {
		const message = verificationStageWriteErrorMessage(
			{ code: "messagePermissions", missing: ["SendMessages", "EmbedLinks"] },
			{ messageChannelId: "300" },
			text,
			names,
		);

		expect(message).toBe(
			"WolfStar cannot post in #mod-log: it lacks Send Messages and Embed Links. The verification message was not posted.",
		);
	});

	it("says the problem of a stage as the editor does", () => {
		const message = verificationStageWriteErrorMessage(
			{ code: "stage", problem: "question" },
			{},
			text,
			names,
		);

		expect(message).toBe("Write the question, 200 characters at most.");
	});

	it("says a conflict asks for a reload", () => {
		const message = verificationStageWriteErrorMessage({ code: "conflict" }, {}, text, names);

		expect(message).toBe(
			"Another administrator changed the verification. Reload it, then try again.",
		);
	});
});

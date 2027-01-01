import type { VerificationQueueEntry, VerificationRuleInput } from "#shared/utils/verification";
import { validateVerificationRule } from "#shared/utils/verification";
import { describe, expect, it } from "vitest";
import {
	createVerificationRuleDraft,
	formatVerificationAgo,
	verificationActionChips,
	verificationConditionChips,
	verificationDecision,
	verificationDraftToInput,
	verificationFailureKey,
	verificationRuleErrorKey,
	verificationRuleSummary,
	verificationRuleToDraft,
	verificationRuleTone,
	verificationSignals,
	verificationVerifyLink,
	parseVerificationDays,
	toggleVerificationHold,
	toggleVerificationHardAction,
	toggleVerificationRole,
	type VerificationNames,
	type VerificationText,
} from "~/utils/verification";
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

const text: VerificationText = {
	tc: (key, params) => {
		const values = typeof params === "number" ? { count: params } : params;
		const count = Number(values.count);
		const forms = lookup(key).split(" | ");
		const form = forms.length === 3 ? forms[count === 0 ? 0 : count === 1 ? 1 : 2] : forms[0];
		return interpolate(form ?? "", values);
	},
	ts: (key, params) => interpolate(lookup(key), params),
};

const names: VerificationNames = {
	channel: (id) => (id === "300" ? "mod-chat" : null),
	role: (id) => (id === "200" ? "Quarantine" : null),
};

const DAY = 86_400;

function makeRule(overrides: Partial<VerificationRuleInput> = {}): VerificationRuleInput {
	return {
		accountAgeMax: null,
		alertChannelId: null,
		defaultAvatar: false,
		directMessage: false,
		enabled: true,
		generatedName: false,
		hardAction: null,
		name: "Fresh accounts",
		nameContains: null,
		roleId: null,
		verify: false,
		unverifiedBot: false,
		...overrides,
	};
}

describe("verification rule chips", () => {
	it("lists every condition a rule sets, in the design's order", () => {
		const rule = makeRule({
			accountAgeMax: 7 * DAY,
			defaultAvatar: true,
			generatedName: true,
			nameContains: "nitro",
			unverifiedBot: true,
		});

		expect(verificationConditionChips(rule, text)).toStrictEqual([
			"< 7 days",
			"Default avatar",
			"Generated name",
			"Name has “nitro”",
			"Unverified app",
		]);
		expect(verificationConditionChips(makeRule({ accountAgeMax: DAY }), text)).toStrictEqual([
			"< 1 day",
		]);
	});

	it("names the role and the channel of the actions, or says they are gone", () => {
		const rule = makeRule({
			alertChannelId: "300",
			directMessage: true,
			roleId: "200",
			verify: true,
		});
		expect(verificationActionChips(rule, text, names)).toStrictEqual([
			"Flag",
			"@Quarantine",
			"DM",
			"Alert #mod-chat",
		]);

		const gone = makeRule({ alertChannelId: "999", hardAction: "Ban" });
		expect(verificationActionChips(gone, text, names)).toStrictEqual([
			"Alert #deleted-channel",
			"Ban",
		]);
	});

	it("tones a rule by the hardest thing it does", () => {
		expect(verificationRuleTone(makeRule({ hardAction: "Kick" }))).toBe("error");
		expect(verificationRuleTone(makeRule({ hardAction: "Ban" }))).toBe("error");
		expect(verificationRuleTone(makeRule({ verify: true }))).toBe("primary");
		expect(verificationRuleTone(makeRule({ directMessage: true }))).toBe("warning");
	});
});

describe("verificationRuleSummary", () => {
	it("says what the rule does in one sentence", () => {
		const rule = makeRule({
			accountAgeMax: 7 * DAY,
			alertChannelId: "300",
			directMessage: true,
			verify: true,
		});

		expect(verificationRuleSummary(rule, text, names, "en")).toBe(
			"A member who joins with an account younger than 7 days is flagged and is told why in a DM, and #mod-chat is alerted.",
		);
	});

	it("puts the kick first and lists three conditions", () => {
		const rule = makeRule({
			accountAgeMax: 30 * DAY,
			defaultAvatar: true,
			generatedName: true,
			hardAction: "Kick",
		});

		expect(verificationRuleSummary(rule, text, names, "en")).toBe(
			"A member who joins with an account younger than 30 days, a default avatar, and a generated-looking name is kicked and a case is opened.",
		);
	});

	it("leaves an ellipsis for what the rule does not set yet", () => {
		const rule = makeRule({ name: "" });
		expect(verificationRuleSummary(rule, text, names, "en")).toBe(
			"A member who joins with … ….",
		);
	});
});

describe("the rule draft", () => {
	it("starts a new rule as the design does, with the flag when a stage holds the members", () => {
		const draft = createVerificationRuleDraft(true);
		expect(draft).toMatchObject({
			accountAge: true,
			accountAgeDays: 7,
			directMessage: true,
			enabled: true,
			verify: true,
		});
		expect(createVerificationRuleDraft(false).verify).toBe(false);
	});

	it("goes back to the rule it was made from", () => {
		const rule = makeRule({
			accountAgeMax: 14 * DAY,
			alertChannelId: "300",
			nameContains: "free nitro",
			roleId: "200",
		});

		expect(verificationDraftToInput(verificationRuleToDraft(rule))).toStrictEqual(rule);
	});

	it("keeps a ticked box's empty field, so the validation names it", () => {
		const draft = {
			...createVerificationRuleDraft(false),
			accountAgeDays: null,
			name: "  Raids  ",
		};
		const input = verificationDraftToInput(draft);

		expect(input.name).toBe("Raids");
		expect(input.accountAgeMax).toBe(0);
		expect(validateVerificationRule(input, { canHold: false })).toBe("accountAge");

		const named = verificationDraftToInput({
			...createVerificationRuleDraft(false),
			accountAge: false,
			name: "Names",
			nameContains: true,
			nameContainsText: " ",
		});
		expect(validateVerificationRule(named, { canHold: false })).toBe("nameContains");
	});

	it("drops a role or a channel that is ticked but not picked", () => {
		const input = verificationDraftToInput({
			...createVerificationRuleDraft(false),
			alert: true,
			directMessage: false,
			giveRole: true,
			name: "Quiet",
		});

		expect(input.roleId).toBeNull();
		expect(input.alertChannelId).toBeNull();
		expect(validateVerificationRule(input, { canHold: false })).toBe("actions");
	});

	it("refuses the flag while no stage holds the members", () => {
		const input = verificationDraftToInput({
			...createVerificationRuleDraft(true),
			name: "Fresh",
		});
		expect(validateVerificationRule(input, { canHold: false })).toBe("noFlaggedStage");
		expect(validateVerificationRule(input, { canHold: true })).toBeNull();
	});
});

describe("kick and ban exclusivity", () => {
	const base = {
		...createVerificationRuleDraft(true),
		giveRole: true,
		roleId: "200",
	};

	it("turns off the flag and the role when a kick or a ban is ticked", () => {
		const kicked = toggleVerificationHardAction(base, "Kick");
		expect(kicked).toMatchObject({
			giveRole: false,
			hardAction: "Kick",
			verify: false,
		});

		const banned = toggleVerificationHardAction(kicked, "Ban");
		expect(banned.hardAction).toBe("Ban");

		expect(toggleVerificationHardAction(banned, "Ban").hardAction).toBeNull();
	});

	it("drops the kick or the ban when the flag or a role is ticked again", () => {
		const banned = toggleVerificationHardAction(base, "Ban");

		expect(toggleVerificationHold(banned)).toMatchObject({
			hardAction: null,
			verify: true,
		});
		expect(toggleVerificationRole(banned)).toMatchObject({ giveRole: true, hardAction: null });
		// Unticking leaves the kick or ban alone.
		expect(toggleVerificationHold(base).verify).toBe(false);
	});
});

describe("the editor's fields", () => {
	it("keeps the digits of the days, four at most", () => {
		expect(parseVerificationDays("7")).toBe(7);
		expect(parseVerificationDays("1a2")).toBe(12);
		expect(parseVerificationDays("123456")).toBe(1234);
		expect(parseVerificationDays("")).toBeNull();
		expect(parseVerificationDays(null)).toBeNull();
	});

	it("prints the verification link without the scheme", () => {
		expect(
			verificationVerifyLink("https://wolfstar.rocks/", "254360814063058944"),
		).toStrictEqual({
			href: "https://wolfstar.rocks/verify/254360814063058944",
			label: "wolfstar.rocks/verify/254360814063058944",
		});
	});
});

describe("the queue rows", () => {
	const entry: Pick<
		VerificationQueueEntry,
		"defaultAvatar" | "generatedName" | "linkedAccounts" | "status" | "resolution" | "moderator"
	> = {
		defaultAvatar: true,
		generatedName: true,
		linkedAccounts: 0,
		moderator: null,
		resolution: null,
		status: "Waiting",
	};

	it("lists the signals the rule saw", () => {
		expect(verificationSignals(entry, text)).toBe(
			"default avatar, generated name, no linked accounts",
		);
		expect(
			verificationSignals(
				{ ...entry, defaultAvatar: false, generatedName: false, linkedAccounts: 2 },
				text,
			),
		).toBe("2 linked accounts");
	});

	it("says who or what decided a row", () => {
		expect(
			verificationDecision({ ...entry, resolution: "Stages", status: "Verified" }, text),
		).toBe("Verified by the stages");
		expect(
			verificationDecision({ ...entry, resolution: "TimeLimit", status: "Kicked" }, text),
		).toBe("Kicked when the time ran out");
		expect(
			verificationDecision({ ...entry, resolution: "Attempts", status: "Failed" }, text),
		).toBe("Failed after too many attempts");
		expect(verificationDecision({ ...entry, resolution: "Rule", status: "Banned" }, text)).toBe(
			"Banned by the rule",
		);
		expect(
			verificationDecision(
				{
					...entry,
					moderator: {
						avatarUrl: null,
						displayName: "Stella",
						id: "1",
						username: "stella",
					},
					resolution: "Moderator",
					status: "Kicked",
				},
				text,
			),
		).toBe("Kicked by Stella");
		expect(verificationDecision({ ...entry, status: "Left" }, text)).toBe("Left");
	});

	it("says how old an account is in its largest unit", () => {
		const now = Date.UTC(2026, 10, 5);
		expect(formatVerificationAgo(now - 5 * DAY * 1000, now, "en")).toBe("5 days ago");
		expect(formatVerificationAgo(now - 12 * 3600 * 1000, now, "en")).toBe("12 hours ago");
		expect(formatVerificationAgo(now - 30 * 1000, now, "en")).toBe("1 minute ago");
	});
});

describe("the messages of the refusals", () => {
	it("words every failure the bot knows, and one for the rest", () => {
		expect(text.ts(verificationFailureKey("MissingPermissions"))).toContain("permission");
		expect(text.ts(verificationFailureKey("Stale"))).toBe(
			"the member moved on in the meantime.",
		);
		expect(verificationFailureKey("unknown")).toBe(
			"guild_settings.verification.failures.unknown",
		);
	});

	it("words the route's refusals and the editor's problems alike", () => {
		expect(text.ts(verificationRuleErrorKey("limit"))).toContain("10 rules");
		expect(text.ts(verificationRuleErrorKey("name"))).toBe("Give the rule a name.");
		expect(text.ts(verificationRuleErrorKey("noFlaggedStage"))).toBe(
			"Turn on a stage for flagged members before a rule flags members.",
		);
	});
});

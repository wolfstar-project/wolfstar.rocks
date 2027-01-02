import {
	accountAgeDays,
	accountAgeSeconds,
	VerificationFailureCodes,
	parseVerificationRequestError,
	SecondsPerDay,
	validateVerificationRule,
	type VerificationRuleInput,
} from "#shared/utils/verification";
import { describe, expect, it } from "vitest";

function rule(overrides: Partial<VerificationRuleInput> = {}): VerificationRuleInput {
	return {
		name: "New accounts",
		enabled: true,
		accountAgeMax: 7 * SecondsPerDay,
		defaultAvatar: false,
		generatedName: false,
		nameContains: null,
		unverifiedBot: false,
		verify: true,
		roleId: null,
		directMessage: false,
		alertChannelId: null,
		hardAction: null,
		...overrides,
	};
}

describe("validateVerificationRule", () => {
	it("accepts a rule with a name, a condition and an action", () => {
		expect(validateVerificationRule(rule())).toBeNull();
		expect(
			validateVerificationRule(
				rule({
					accountAgeMax: null,
					defaultAvatar: true,
					verify: false,
					hardAction: "Ban",
				}),
			),
		).toBeNull();
	});

	it.each([
		["an empty name", { name: "   " }, "name"],
		["a name longer than 32", { name: "x".repeat(33) }, "name"],
		[
			"no condition",
			{
				accountAgeMax: null,
				defaultAvatar: false,
				generatedName: false,
				nameContains: null,
				unverifiedBot: false,
			},
			"conditions",
		],
		["an age under a day", { accountAgeMax: SecondsPerDay - 1 }, "accountAge"],
		["an age over 9999 days", { accountAgeMax: 10_000 * SecondsPerDay }, "accountAge"],
		["an age that is not whole", { accountAgeMax: 1.5 * SecondsPerDay + 0.5 }, "accountAge"],
		["an empty name text", { nameContains: " " }, "nameContains"],
		["a name text longer than 32", { nameContains: "y".repeat(33) }, "nameContains"],
		["no action", { verify: false }, "actions"],
		["a kick that also flags the member", { hardAction: "Kick" }, "hardActionConflict"],
		[
			"a ban that also gives a role",
			{ verify: false, hardAction: "Ban", roleId: "123456789012345678" },
			"hardActionConflict",
		],
	] as const)("refuses %s", (_name, overrides, problem) => {
		expect(validateVerificationRule(rule(overrides))).toBe(problem);
	});

	it("names the first problem in the order the editor shows them", () => {
		expect(
			validateVerificationRule(
				rule({ name: "", accountAgeMax: 1, verify: false, hardAction: null }),
			),
		).toBe("name");
		expect(validateVerificationRule(rule({ accountAgeMax: 1, verify: false }))).toBe(
			"accountAge",
		);
	});

	it("refuses the flag while no stage holds the members only when the editor says so", () => {
		expect(validateVerificationRule(rule(), { canHold: false })).toBe("noFlaggedStage");
		expect(validateVerificationRule(rule(), { canHold: true })).toBeNull();
		expect(validateVerificationRule(rule())).toBeNull();
		expect(
			validateVerificationRule(rule({ verify: false, directMessage: true }), {
				canHold: false,
			}),
		).toBeNull();
	});
});

describe("the conversions of the editor", () => {
	it("reads the seconds of an account age as days, and back", () => {
		expect(accountAgeDays(7 * SecondsPerDay)).toBe(7);
		expect(accountAgeSeconds(7)).toBe(604_800);
		expect(accountAgeDays(accountAgeSeconds(9999))).toBe(9999);
	});
});

describe("parseVerificationRequestError", () => {
	it("reads the code and the detail the bot wrote", () => {
		expect(
			parseVerificationRequestError("Stale: The member does not wait at that stage."),
		).toStrictEqual({
			code: "Stale",
			detail: "The member does not wait at that stage.",
		});
		expect(
			parseVerificationRequestError("Refused: Missing Permissions: Kick Members"),
		).toStrictEqual({
			code: "Refused",
			detail: "Missing Permissions: Kick Members",
		});
	});

	it("reads a code it does not know as unknown, with the whole text", () => {
		expect(parseVerificationRequestError("Exploded: Boom")).toStrictEqual({
			code: "unknown",
			detail: "Exploded: Boom",
		});
		expect(parseVerificationRequestError("no separator")).toStrictEqual({
			code: "unknown",
			detail: "no separator",
		});
	});

	it("knows every failure code of the bot", () => {
		for (const code of VerificationFailureCodes) {
			expect(parseVerificationRequestError(`${code}: x`).code).toBe(code);
		}
	});
});

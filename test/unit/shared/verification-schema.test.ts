import {
	VerificationModeratorRequestBodySchema,
	VerificationQueueQuerySchema,
	VerificationRuleFieldsSchema,
	VerificationRuleInputSchema,
	VerificationRulePatchSchema,
	VerificationVerifyBodySchema,
} from "#shared/schemas/verification";
import { safeParse } from "valibot";
import { describe, expect, it } from "vitest";

const ROLE = "234567890123456789";

describe("VerificationRuleFieldsSchema", () => {
	it("fills what a body leaves out with the bot's defaults, and trims the texts", () => {
		const result = safeParse(VerificationRuleFieldsSchema, {
			name: "  Raid  ",
			defaultAvatar: true,
			nameContains: " free nitro ",
			roleId: ROLE,
		});

		expect(result.success).toBe(true);
		expect(result.output).toStrictEqual({
			name: "Raid",
			enabled: true,
			accountAgeMax: null,
			defaultAvatar: true,
			generatedName: false,
			nameContains: "free nitro",
			unverifiedBot: false,
			verify: false,
			roleId: ROLE,
			directMessage: false,
			alertChannelId: null,
			hardAction: null,
		});
	});

	it.each([
		["no name", {}],
		["a role that is no Discord ID", { name: "a", roleId: "role" }],
		["a hard action the bot does not have", { name: "a", hardAction: "Mute" }],
		["an age that is text", { name: "a", accountAgeMax: "7" }],
	])("refuses %s", (_name, body) => {
		expect(safeParse(VerificationRuleFieldsSchema, body).success).toBe(false);
	});
});

describe("VerificationRuleInputSchema", () => {
	it("refuses a rule the bot could not run, with its problem as the message", () => {
		const result = safeParse(VerificationRuleInputSchema, { name: "Empty" });

		expect(result.success).toBe(false);
		expect(result.issues?.[0]?.message).toBe("conditions");
	});

	it("accepts a whole rule", () => {
		expect(
			safeParse(VerificationRuleInputSchema, {
				name: "Bots",
				unverifiedBot: true,
				hardAction: "Kick",
			}).success,
		).toBe(true);
	});
});

describe("VerificationRulePatchSchema", () => {
	it("takes only the fields that change", () => {
		const result = safeParse(VerificationRulePatchSchema, { enabled: false });
		expect(result.output).toStrictEqual({ enabled: false });
	});

	it("refuses a field of the wrong type", () => {
		expect(safeParse(VerificationRulePatchSchema, { enabled: "no" }).success).toBe(false);
	});
});

describe("VerificationQueueQuerySchema", () => {
	it("reads every status by default, and a cursor", () => {
		expect(safeParse(VerificationQueueQuerySchema, {}).output).toStrictEqual({ status: "all" });
		expect(
			safeParse(VerificationQueueQuerySchema, { status: "Waiting", cursor: "42" }).output,
		).toStrictEqual({
			status: "Waiting",
			cursor: "42",
		});
		expect(
			safeParse(VerificationQueueQuerySchema, { status: "Waiting", cursor: "1-42" }).success,
		).toBe(true);
	});

	it.each([
		["a status the queue does not filter on", { status: "Left" }],
		["a cursor that is not a row ID", { cursor: "-1" }],
	])("refuses %s", (_name, query) => {
		expect(safeParse(VerificationQueueQuerySchema, query).success).toBe(false);
	});
});

describe("VerificationModeratorRequestBodySchema", () => {
	it("reads each kind with what it needs", () => {
		expect(
			safeParse(VerificationModeratorRequestBodySchema, { kind: "Verify", memberRowId: "5" })
				.output,
		).toStrictEqual({ kind: "Verify", memberRowId: "5" });
		expect(
			safeParse(VerificationModeratorRequestBodySchema, {
				kind: "Kick",
				memberRowId: "5",
				reason: "  raid  ",
			}).output,
		).toStrictEqual({ kind: "Kick", memberRowId: "5", reason: "raid" });
	});

	it.each([
		["a trust check, which is the page's", { kind: "Trust", memberRowId: "5" }],
		["a verify with no row", { kind: "Verify" }],
		["a reason longer than 500", { kind: "Kick", memberRowId: "5", reason: "x".repeat(501) }],
	])("refuses %s", (_name, body) => {
		expect(safeParse(VerificationModeratorRequestBodySchema, body).success).toBe(false);
	});
});

describe("VerificationVerifyBodySchema", () => {
	const body = { memberRowId: "5", stageId: "7" };

	it("takes the row and the stage, with a Turnstile token or none", () => {
		expect(safeParse(VerificationVerifyBodySchema, body).success).toBe(true);
		expect(
			safeParse(VerificationVerifyBodySchema, { ...body, turnstileToken: "token" }).success,
		).toBe(true);
	});

	it.each([
		["no row", { stageId: "7" }],
		["no stage", { memberRowId: "5" }],
		["a token past Turnstile's length", { ...body, turnstileToken: "x".repeat(2049) }],
	])("refuses %s", (_name, invalid) => {
		expect(safeParse(VerificationVerifyBodySchema, invalid).success).toBe(false);
	});
});

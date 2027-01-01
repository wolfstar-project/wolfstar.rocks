import {
	measureVerificationTrust,
	type VerificationTrustInput,
} from "#server/utils/verification/trust";
import { describe, expect, it } from "vitest";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 5);
const STAFF = 1 << 0;
const SPAMMER = 1 << 20;

/** An account that meets every level: old enough, off the list, linked, with a badge and an avatar. */
function input(overrides: Partial<VerificationTrustInput> = {}): VerificationTrustInput {
	return {
		accountCreatedAt: NOW - 30 * DAY,
		now: NOW,
		ruleAccountAgeMax: 7 * 86_400,
		checks: { connections: true, sharedBans: true },
		sharedBan: false,
		linkedAccounts: 2,
		publicFlags: STAFF,
		hasAvatar: true,
		minimumTrust: 3,
		...overrides,
	};
}

describe("measureVerificationTrust", () => {
	it("gives 3 to an account that meets every level, with nothing missing", () => {
		expect(measureVerificationTrust(input())).toStrictEqual({
			level: 3,
			linkedAccounts: 2,
			missing: [],
		});
	});

	it("gives 0 to an account younger than the age of the rule", () => {
		const trust = measureVerificationTrust(input({ accountCreatedAt: NOW - 2 * DAY }));
		expect(trust.level).toBe(0);
		expect(trust.missing).toStrictEqual(["accountAge"]);
	});

	it("gives 0 to an account on the shared ban list, when the guild checks it", () => {
		expect(measureVerificationTrust(input({ sharedBan: true })).missing).toStrictEqual([
			"sharedBan",
		]);
		expect(
			measureVerificationTrust(
				input({ sharedBan: true, checks: { connections: true, sharedBans: false } }),
			).level,
		).toBe(3);
	});

	it("counts the age as enough when the rule is gone or had no age condition", () => {
		expect(
			measureVerificationTrust(
				input({ accountCreatedAt: NOW - DAY, ruleAccountAgeMax: null }),
			).level,
		).toBe(3);
	});

	it("gives 1 to an account with no linked account, when the guild reads them", () => {
		const trust = measureVerificationTrust(input({ linkedAccounts: 0 }));
		expect(trust.level).toBe(1);
		expect(trust.missing).toStrictEqual(["linkedAccount"]);
	});

	it("asks nothing more for level 2 than level 1 when the guild does not read linked accounts", () => {
		const trust = measureVerificationTrust(
			input({
				linkedAccounts: 0,
				checks: { connections: false, sharedBans: true },
				minimumTrust: 2,
			}),
		);
		expect(trust).toStrictEqual({ level: 3, linkedAccounts: 0, missing: [] });
	});

	it("gives 2 to an account with no badge or with the default avatar", () => {
		expect(measureVerificationTrust(input({ publicFlags: 0 }))).toMatchObject({
			level: 2,
			missing: ["badges"],
		});
		expect(measureVerificationTrust(input({ hasAvatar: false }))).toMatchObject({
			level: 2,
			missing: ["avatar"],
		});
		expect(
			measureVerificationTrust(input({ publicFlags: 0, hasAvatar: false })).missing,
		).toStrictEqual(["badges", "avatar"]);
	});

	it("does not count the spammer flag as a badge", () => {
		expect(measureVerificationTrust(input({ publicFlags: SPAMMER })).missing).toStrictEqual([
			"badges",
		]);
	});

	it("names only what keeps the account below the guild's minimum", () => {
		const account = input({ linkedAccounts: 0, publicFlags: 0, hasAvatar: false });
		expect(measureVerificationTrust({ ...account, minimumTrust: 1 })).toStrictEqual({
			level: 1,
			linkedAccounts: 0,
			missing: [],
		});
		expect(measureVerificationTrust({ ...account, minimumTrust: 2 }).missing).toStrictEqual([
			"linkedAccount",
		]);
		expect(measureVerificationTrust({ ...account, minimumTrust: 3 }).missing).toStrictEqual([
			"linkedAccount",
			"badges",
			"avatar",
		]);
	});

	it("names the gaps of every level up to the minimum, a lower one included", () => {
		const trust = measureVerificationTrust(
			input({ accountCreatedAt: NOW - DAY, linkedAccounts: 0, hasAvatar: false }),
		);
		expect(trust.level).toBe(0);
		expect(trust.missing).toStrictEqual(["accountAge", "linkedAccount", "avatar"]);
	});
});

import {
	assertVerificationRolesDiffer,
	findUnmanageableVerificationRole,
} from "#server/utils/verification/settings";
import { verificationErrors } from "#shared/errors";
import { describe, expect, it } from "vitest";

const PENDING = "234567890123456789";
const VERIFIED = "234567890123456790";

function refusal(run: () => void) {
	try {
		run();
	} catch (error) {
		return error;
	}
	return null;
}

describe("assertVerificationRolesDiffer", () => {
	const current = { verificationPendingRole: PENDING, verificationVerifiedRole: null };

	it("refuses one role for the pending and the verified roles, with 422", () => {
		expect(
			refusal(() =>
				assertVerificationRolesDiffer(current, { verificationVerifiedRole: PENDING }),
			),
		).toMatchObject({ status: 422, code: verificationErrors.SAME_ROLES.code });
		expect(
			refusal(() =>
				assertVerificationRolesDiffer(
					{ verificationPendingRole: null, verificationVerifiedRole: null },
					{ verificationPendingRole: VERIFIED, verificationVerifiedRole: VERIFIED },
				),
			),
		).toMatchObject({ status: 422 });
	});

	it("lets two roles, a role reset, and a change of other keys through", () => {
		expect(
			refusal(() =>
				assertVerificationRolesDiffer(current, { verificationVerifiedRole: VERIFIED }),
			),
		).toBeNull();
		expect(
			refusal(() =>
				assertVerificationRolesDiffer(
					{ verificationPendingRole: PENDING, verificationVerifiedRole: PENDING },
					{ verificationPendingRole: null },
				),
			),
		).toBeNull();
		expect(
			refusal(() =>
				assertVerificationRolesDiffer(
					{ verificationPendingRole: PENDING, verificationVerifiedRole: PENDING },
					{ verificationEnabled: true },
				),
			),
		).toBeNull();
	});
});

describe("findUnmanageableVerificationRole", () => {
	const GUILD = "100000000000000000";
	const BOT_ROLE = "300000000000000001";
	const roles = [
		{ id: GUILD, position: 0 },
		{ id: "300000000000000002", position: 2 },
		{ id: BOT_ROLE, position: 5, managed: true },
		{ id: "300000000000000003", position: 3, managed: true },
		{ id: "300000000000000004", position: 8 },
	];
	const find = (...ids: string[]) =>
		findUnmanageableVerificationRole(GUILD, roles, [BOT_ROLE], ids);

	it("takes a role below the bot's highest that no integration manages", () => {
		expect(find("300000000000000002")).toBeNull();
	});

	it("refuses a role at or above the bot's highest, a managed one, @everyone and an unknown one", () => {
		expect(find("300000000000000004")).toBe("300000000000000004");
		expect(find(BOT_ROLE)).toBe(BOT_ROLE);
		expect(find("300000000000000003")).toBe("300000000000000003");
		expect(find(GUILD)).toBe(GUILD);
		expect(find("999999999999999999")).toBe("999999999999999999");
	});
});

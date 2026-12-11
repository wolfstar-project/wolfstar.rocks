import { isCaseModerator } from "#server/utils/moderation/access";
import { PermissionFlagsBits } from "discord-api-types/v10";
import { describe, expect, it } from "vitest";

const base = {
	userId: "2",
	ownerId: "1",
	roleIds: ["10"],
	permissions: 0n,
	settings: { rolesModerator: [] as string[], rolesAdmin: [] as string[] },
};

describe("isCaseModerator", () => {
	it("lets the owner in", () => {
		expect(isCaseModerator({ ...base, userId: "1" })).toBe(true);
	});

	it("asks for Manage Server when no roles are set", () => {
		expect(isCaseModerator(base)).toBe(false);
		expect(isCaseModerator({ ...base, permissions: PermissionFlagsBits.ManageGuild })).toBe(
			true,
		);
		expect(isCaseModerator({ ...base, permissions: PermissionFlagsBits.Administrator })).toBe(
			true,
		);
	});

	it("takes the moderator roles when they are set", () => {
		const settings = { rolesModerator: ["10"], rolesAdmin: [] };
		expect(isCaseModerator({ ...base, settings })).toBe(true);
		expect(
			isCaseModerator({ ...base, settings: { ...settings, rolesModerator: ["11"] } }),
		).toBe(false);
	});

	it("keeps Manage Server from opening it once the administrator roles are set", () => {
		const settings = { rolesModerator: ["11"], rolesAdmin: ["12"] };
		expect(
			isCaseModerator({ ...base, settings, permissions: PermissionFlagsBits.ManageGuild }),
		).toBe(false);
		expect(isCaseModerator({ ...base, settings, roleIds: ["12"] })).toBe(true);
	});
});

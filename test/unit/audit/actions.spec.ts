import {
	authAudit,
	DASHBOARD_AUDIT_ACTIONS,
	DASHBOARD_AUDIT_STORED_ACTIONS,
	guildAudit,
	LEGACY_AUDIT_ACTION_ALIASES,
	resolveDashboardAuditAction,
	userAudit,
} from "#shared/audit/actions";
import { describe, expect, it } from "vitest";

const TEST_ACTOR = { type: "user" as const, id: "123" };

describe("audit catalogs", () => {
	const actions = [
		{ creator: guildAudit.SETTINGS_UPDATE, name: "guild.SETTINGS_UPDATE" },
		{ creator: guildAudit.SETTINGS_ACCESS_DENIED, name: "guild.SETTINGS_ACCESS_DENIED" },
		{ creator: guildAudit.ACCESS_LEGACY_REMOVED, name: "guild.ACCESS_LEGACY_REMOVED" },
		{
			creator: guildAudit.COMMAND_PERMISSIONS_UPDATE,
			name: "guild.COMMAND_PERMISSIONS_UPDATE",
		},
		{
			creator: guildAudit.COMMAND_PERMISSIONS_ACCESS_DENIED,
			name: "guild.COMMAND_PERMISSIONS_ACCESS_DENIED",
		},
		{ creator: userAudit.SETTINGS_UPDATE, name: "user.SETTINGS_UPDATE" },
		{ creator: authAudit.LOGIN, name: "auth.LOGIN" },
		{ creator: authAudit.LOGOUT, name: "auth.LOGOUT" },
		{ creator: authAudit.SESSION_REFRESH, name: "auth.SESSION_REFRESH" },
		{ creator: authAudit.OAUTH_STATE_INVALID, name: "auth.OAUTH_STATE_INVALID" },
	] as const;

	for (const { creator, name } of actions) {
		it(`${name}: the creator is callable and sets the action`, () => {
			expect(creator({ actor: TEST_ACTOR }).action).toBe(name);
			expect(creator.action).toBe(name);
		});
	}

	it("keeps the actor the caller passes", () => {
		const actor = { type: "user" as const, id: "456", displayName: "Alice" };
		expect(authAudit.LOGIN({ actor }).actor).toEqual(actor);
	});
});

describe("DASHBOARD_AUDIT_ACTIONS", () => {
	it("lists the access and command permissions actions in the activity feed", () => {
		expect(DASHBOARD_AUDIT_ACTIONS).toEqual(
			expect.arrayContaining([
				guildAudit.ACCESS_LEGACY_REMOVED.action,
				guildAudit.COMMAND_PERMISSIONS_UPDATE.action,
				guildAudit.COMMAND_PERMISSIONS_ACCESS_DENIED.action,
			]),
		);
	});

	it("lists every action of the guild catalog and nothing else", () => {
		expect([...DASHBOARD_AUDIT_ACTIONS].toSorted()).toEqual(
			[...guildAudit._actions].toSorted(),
		);
	});
});

describe("legacy audit action names", () => {
	it("maps each name the rows were stored under to the action it became", () => {
		expect(LEGACY_AUDIT_ACTION_ALIASES).toEqual({
			"guild.settings.update": guildAudit.SETTINGS_UPDATE.action,
			"guild.settings.access-denied": guildAudit.SETTINGS_ACCESS_DENIED.action,
			"guild.access.legacy-removed": guildAudit.ACCESS_LEGACY_REMOVED.action,
			"guild.command-permissions.update": guildAudit.COMMAND_PERMISSIONS_UPDATE.action,
			"guild.command-permissions.access-denied":
				guildAudit.COMMAND_PERMISSIONS_ACCESS_DENIED.action,
		});
	});

	it("lets the feed query read both the current and the legacy names", () => {
		expect(DASHBOARD_AUDIT_STORED_ACTIONS).toEqual(
			expect.arrayContaining([guildAudit.SETTINGS_UPDATE.action, "guild.settings.update"]),
		);
		expect(DASHBOARD_AUDIT_STORED_ACTIONS).toHaveLength(DASHBOARD_AUDIT_ACTIONS.length * 2);
	});

	it("resolves a stored name, current or legacy, and refuses any other", () => {
		expect(resolveDashboardAuditAction("guild.settings.update")).toBe(
			guildAudit.SETTINGS_UPDATE.action,
		);
		expect(resolveDashboardAuditAction(guildAudit.SETTINGS_UPDATE.action)).toBe(
			guildAudit.SETTINGS_UPDATE.action,
		);
		expect(resolveDashboardAuditAction("user.settings.update")).toBeUndefined();
		expect(resolveDashboardAuditAction(userAudit.SETTINGS_UPDATE.action)).toBeUndefined();
	});
});

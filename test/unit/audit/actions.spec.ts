import { authAudit, DASHBOARD_AUDIT_ACTIONS, guildAudit, userAudit } from "#shared/audit/actions";
import { describe, expect, it } from "vitest";

const TEST_ACTOR = { type: "user" as const, id: "123" };

describe("audit actions", () => {
	// The names are stored in `AuditEvent`, which the bot reads and writes too:
	// changing one here splits the table, so each is pinned.
	const actions = [
		{ creator: guildAudit.SETTINGS_UPDATE, name: "guild.settings.update" },
		{ creator: guildAudit.SETTINGS_ACCESS_DENIED, name: "guild.settings.access-denied" },
		{ creator: guildAudit.ACCESS_LEGACY_REMOVED, name: "guild.access.legacy-removed" },
		{
			creator: guildAudit.COMMAND_PERMISSIONS_UPDATE,
			name: "guild.command-permissions.update",
		},
		{
			creator: guildAudit.COMMAND_PERMISSIONS_ACCESS_DENIED,
			name: "guild.command-permissions.access-denied",
		},
		{ creator: userAudit.SETTINGS_UPDATE, name: "user.settings.update" },
		{ creator: authAudit.LOGIN, name: "user.login" },
		{ creator: authAudit.LOGOUT, name: "user.logout" },
		{ creator: authAudit.SESSION_REFRESH, name: "session.refresh" },
		{ creator: authAudit.OAUTH_STATE_INVALID, name: "oauth.state.invalid" },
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

	it("lists every guild action and nothing else", () => {
		expect([...DASHBOARD_AUDIT_ACTIONS].toSorted()).toEqual(
			Object.values(guildAudit)
				.map((creator) => creator.action)
				.toSorted(),
		);
	});
});

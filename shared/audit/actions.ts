import type { GuildAuditAction } from "./catalogs/guild";
import { authAudit } from "./catalogs/auth";
import { guildAudit } from "./catalogs/guild";
import { userAudit } from "./catalogs/user";

export { authAudit, guildAudit, userAudit };
export type { GuildAuditAction };

declare module "evlog" {
	interface RegisteredAuditCatalogs {
		guild: typeof guildAudit;
		user: typeof userAudit;
		auth: typeof authAudit;
	}
}

/** The actions the activity feed of a server lists. */
export const DASHBOARD_AUDIT_ACTIONS: readonly GuildAuditAction[] = [
	guildAudit.SETTINGS_UPDATE.action,
	guildAudit.SETTINGS_ACCESS_DENIED.action,
	guildAudit.ACCESS_LEGACY_REMOVED.action,
	guildAudit.COMMAND_PERMISSIONS_UPDATE.action,
	guildAudit.COMMAND_PERMISSIONS_ACCESS_DENIED.action,
];

/**
 * The names the dashboard's actions were stored under before the catalogs.
 * `AuditEvent` rows are never rewritten (the hash chain covers them), so the
 * feed reads both: a legacy name is listed with the action it became.
 * The bot still writes `guild.settings.update` and `guild.settings.access-denied`,
 * so those two stay as long as it does; its `add`, `remove` and `command.execute`
 * actions were never listed in the feed.
 */
export const LEGACY_AUDIT_ACTION_ALIASES: Readonly<Record<string, GuildAuditAction>> = {
	"guild.settings.update": guildAudit.SETTINGS_UPDATE.action,
	"guild.settings.access-denied": guildAudit.SETTINGS_ACCESS_DENIED.action,
	"guild.access.legacy-removed": guildAudit.ACCESS_LEGACY_REMOVED.action,
	"guild.command-permissions.update": guildAudit.COMMAND_PERMISSIONS_UPDATE.action,
	"guild.command-permissions.access-denied": guildAudit.COMMAND_PERMISSIONS_ACCESS_DENIED.action,
};

/** Every name a stored row of the activity feed can carry, current and legacy. */
export const DASHBOARD_AUDIT_STORED_ACTIONS: readonly string[] = [
	...DASHBOARD_AUDIT_ACTIONS,
	...Object.keys(LEGACY_AUDIT_ACTION_ALIASES),
];

/** The action a stored name stands for; `undefined` for one the feed does not list. */
export function resolveDashboardAuditAction(stored: string): GuildAuditAction | undefined {
	const legacy = LEGACY_AUDIT_ACTION_ALIASES[stored];
	if (legacy) return legacy;
	return DASHBOARD_AUDIT_ACTIONS.find((action) => action === stored);
}

import { defineAuditAction } from "evlog";

/**
 * Audit actions are `defineAuditAction` one-offs, not an evlog catalog: the
 * names are stored in `AuditEvent`, a hash-chained table the WolfStar bot reads
 * and writes too (it filters its own feed by `guild.settings.update`, …), so a
 * catalog's `${prefix}.${KEY}` wire format would split one table into two
 * vocabularies. The keys give the call sites the same `guildAudit.X` shape as
 * the error catalogs. See `docs/arch/audit-logging.md`.
 */
export const guildAudit = {
	SETTINGS_UPDATE: defineAuditAction("guild.settings.update"),
	SETTINGS_ACCESS_DENIED: defineAuditAction("guild.settings.access-denied"),
	ACCESS_LEGACY_REMOVED: defineAuditAction("guild.access.legacy-removed"),
	COMMAND_PERMISSIONS_UPDATE: defineAuditAction("guild.command-permissions.update"),
	COMMAND_PERMISSIONS_ACCESS_DENIED: defineAuditAction("guild.command-permissions.access-denied"),
} as const;

/** What a signed-in member changes about their own account. */
export const userAudit = {
	SETTINGS_UPDATE: defineAuditAction("user.settings.update"),
} as const;

/**
 * Sign-in and session events. None is emitted since the move to Better Auth
 * (see `docs/arch/audit-logging.md`); the names stay reserved.
 */
export const authAudit = {
	LOGIN: defineAuditAction("user.login"),
	LOGOUT: defineAuditAction("user.logout"),
	SESSION_REFRESH: defineAuditAction("session.refresh"),
	OAUTH_STATE_INVALID: defineAuditAction("oauth.state.invalid"),
} as const;

export type GuildAuditAction = (typeof guildAudit)[keyof typeof guildAudit]["action"];

/** The actions the activity feed of a server lists. */
export const DASHBOARD_AUDIT_ACTIONS: readonly GuildAuditAction[] = Object.values(guildAudit).map(
	(creator) => creator.action,
);

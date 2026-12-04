import { defineAuditCatalog } from "evlog/catalog";

/**
 * Sign-in and session events. None is emitted since the move to Better Auth
 * (see `docs/arch/audit-logging.md`); the catalog keeps the names reserved.
 */
export const authAudit = defineAuditCatalog("auth", {
	LOGIN: { description: "A member signed in" },
	LOGOUT: { description: "A member signed out" },
	SESSION_REFRESH: { description: "A session's tokens were refreshed" },
	OAUTH_STATE_INVALID: { description: "An OAuth callback came back with an invalid state" },
});

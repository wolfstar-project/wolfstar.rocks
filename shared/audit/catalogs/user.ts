import { defineAuditCatalog } from "evlog/catalog";

/** What a signed-in member changes about their own account. */
export const userAudit = defineAuditCatalog("user", {
	SETTINGS_UPDATE: { description: "A member changed their own preferences" },
});

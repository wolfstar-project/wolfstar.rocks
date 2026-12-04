import { defineAuditCatalog } from "evlog/catalog";

/** Dashboard writes to a server, and the attempts the dashboard refused. */
export const guildAudit = defineAuditCatalog("guild", {
	SETTINGS_UPDATE: {
		description:
			"A dashboard write to a server succeeded: settings, rules, channels, thresholds or appeals",
	},
	SETTINGS_ACCESS_DENIED: {
		description: "A dashboard write to a server was refused",
	},
	ACCESS_LEGACY_REMOVED: {
		description: "The legacy permission nodes of a server were removed",
	},
	COMMAND_PERMISSIONS_UPDATE: {
		description: "A command's Discord permissions were written",
	},
	COMMAND_PERMISSIONS_ACCESS_DENIED: {
		description: "A change of a command's Discord permissions was refused",
	},
});

export type GuildAuditAction = (typeof guildAudit)["_actions"][number];

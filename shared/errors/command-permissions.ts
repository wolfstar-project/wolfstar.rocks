import { defineErrorCatalog } from "evlog/catalog";

// Discord's own rules for who may edit a command's permissions; the editor shows
// which one failed, the server's answer stays one sentence.
const EDITOR_REQUIREMENT = {
	status: 403,
	message: "You cannot change these command permissions",
	why: "Discord asks Manage Server, Manage Roles, the command's own permissions, roles below your highest role and channels you can see",
	fix: "Remove the role or channel named, or ask someone with the missing permission",
} as const;

/** Writing a command's permissions in Discord, `PUT …/command-permissions/:command`. */
export const commandPermissionErrors = defineErrorCatalog("command.permissions", {
	SCOPE_MISSING: {
		status: 403,
		message: "Discord has not authorized command permission changes",
		why: "Your Discord sign-in does not include the permission to change command permissions",
		fix: "Authorize with Discord again from the rules of the command",
	},
	UNKNOWN_COMMAND: {
		status: 404,
		message: "Unknown command",
		why: "Discord has no command of the bot with this id in this server",
		fix: "Reload the command permissions: the command may have been renamed or removed",
	},
	CONFLICT: {
		status: 409,
		message: "These command permissions changed in Discord",
		why: "Someone changed them in Discord after this page loaded them, and saving would erase that change",
		fix: "Reload the command permissions and make the change again",
	},
	RATE_LIMITED: {
		status: 503,
		message: "Discord is rate limiting command permission changes",
		fix: "Send the remaining changes again in a moment",
	},
	DISCORD_REFUSED: {
		status: 403,
		message: "Discord refused the change",
		fix: "Check that you can manage the roles, members and channels named",
	},
	MANAGE_GUILD: EDITOR_REQUIREMENT,
	MANAGE_ROLES: EDITOR_REQUIREMENT,
	ROLE_ABOVE: EDITOR_REQUIREMENT,
	CHANNEL_HIDDEN: EDITOR_REQUIREMENT,
	UNKNOWN_ROLE: EDITOR_REQUIREMENT,
	UNKNOWN_CHANNEL: EDITOR_REQUIREMENT,
	COMMAND_UNAVAILABLE: EDITOR_REQUIREMENT,
});

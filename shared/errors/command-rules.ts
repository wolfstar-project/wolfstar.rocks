import { defineErrorCatalog } from "evlog/catalog";

/** Saving WolfStar's rule of a command, `PUT …/command-rules/:command`. */
export const commandRuleErrors = defineErrorCatalog("command.rules", {
	UNKNOWN_COMMAND: {
		status: 404,
		message: "Unknown command",
		why: "WolfStar has no command with this name",
		fix: "Reload the commands: the command may have been renamed or removed",
	},
	PROTECTED: {
		status: 403,
		message: "This command cannot be changed",
		why: "It is how the other commands are turned back on",
		fix: "Leave this command on and without rules",
	},
	CONFLICT: {
		status: 409,
		message: "This command changed since it was opened",
		why: "Someone saved this command after the editor loaded it, and saving would undo their change",
		fix: "Reload the command's rules and make the change again",
	},
});

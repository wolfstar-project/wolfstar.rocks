import type { antiNukeErrors } from "./anti-nuke";
import type { commandPermissionErrors } from "./command-permissions";
import type { commandRuleErrors } from "./command-rules";
import type { honeypotErrors } from "./honeypot";
import type { joinGuardErrors } from "./join-guard";

export { antiNukeErrors } from "./anti-nuke";
export { commandPermissionErrors } from "./command-permissions";
export { commandRuleErrors } from "./command-rules";
export { honeypotErrors } from "./honeypot";
export { joinGuardErrors } from "./join-guard";

declare module "evlog" {
	interface RegisteredErrorCatalogs {
		"antinuke": typeof antiNukeErrors;
		"command.permissions": typeof commandPermissionErrors;
		"command.rules": typeof commandRuleErrors;
		"honeypot": typeof honeypotErrors;
		"joinguard": typeof joinGuardErrors;
	}
}

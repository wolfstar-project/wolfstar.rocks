import type { commandPermissionErrors } from "./command-permissions";
import type { commandRuleErrors } from "./command-rules";
import type { honeypotErrors } from "./honeypot";
import type { joinGuardErrors } from "./join-guard";

export { commandPermissionErrors } from "./command-permissions";
export { commandRuleErrors } from "./command-rules";
export { honeypotErrors } from "./honeypot";
export { joinGuardErrors } from "./join-guard";

declare module "evlog" {
	interface RegisteredErrorCatalogs {
		"command.permissions": typeof commandPermissionErrors;
		"command.rules": typeof commandRuleErrors;
		"honeypot": typeof honeypotErrors;
		"joinguard": typeof joinGuardErrors;
	}
}

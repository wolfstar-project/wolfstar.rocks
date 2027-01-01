import type { antiNukeErrors } from "./anti-nuke";
import type { commandPermissionErrors } from "./command-permissions";
import type { commandRuleErrors } from "./command-rules";
import type { honeypotErrors } from "./honeypot";
import type { verificationErrors } from "./verification";

export { antiNukeErrors } from "./anti-nuke";
export { commandPermissionErrors } from "./command-permissions";
export { commandRuleErrors } from "./command-rules";
export { honeypotErrors } from "./honeypot";
export { verificationErrors } from "./verification";

declare module "evlog" {
	interface RegisteredErrorCatalogs {
		"antinuke": typeof antiNukeErrors;
		"command.permissions": typeof commandPermissionErrors;
		"command.rules": typeof commandRuleErrors;
		"honeypot": typeof honeypotErrors;
		"verification": typeof verificationErrors;
	}
}

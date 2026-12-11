import type { CaseActionErrorCode } from "~/composables/useModerationCaseActions";

/** The i18n key of what a refused change of a case says, by the code the route answered with. */
export const CASE_ACTION_ERROR_KEY = {
	forbidden: "guild_cases.actions.errors.forbidden",
	generic: "guild_cases.actions.errors.generic",
	invalid: "guild_cases.actions.errors.invalid",
	notFound: "guild_cases.actions.errors.not_found",
	unavailable: "guild_cases.actions.errors.unavailable",
} as const satisfies Record<CaseActionErrorCode, string>;

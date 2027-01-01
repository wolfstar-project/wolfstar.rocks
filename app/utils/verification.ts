import type {
	VerificationFailureCode,
	VerificationRequestError,
	VerificationStatus,
	VerificationHardAction,
	VerificationQueueEntry,
	VerificationRuleInput,
	VerificationRuleProblem,
	VerificationTrust,
	VerificationTrustGap,
} from "#shared/utils/verification";
import {
	accountAgeDays,
	accountAgeSeconds,
	VerificationAccountAgeDays,
	VerificationRuleLimits,
} from "#shared/utils/verification";

/**
 * The words of the Verification section and of the verification page, built
 * from a rule, a row of the queue or a trust level. Nothing here reads a
 * store: the translations and the names of the roles and channels are handed
 * in, so every helper is tested with plain values.
 */

/** The two translation calls of `useI18n()` the helpers need. */
export interface VerificationText {
	ts: (key: string, params?: Record<string, string | number>) => string;
	tc: (key: string, params: number | Record<string, string | number>) => string;
}

/** The names of the roles and channels a rule names, or `null` when they are gone. */
export interface VerificationNames {
	role: (id: string) => string | null;
	channel: (id: string) => string | null;
}

/** The tones of the design's tags; the colours are the theme's tokens. */
export type VerificationTone = "error" | "warning" | "success" | "primary" | "neutral";

// -----------------------------------------------------------------------------
// The rules
// -----------------------------------------------------------------------------

type RuleShape = Pick<
	VerificationRuleInput,
	| "accountAgeMax"
	| "defaultAvatar"
	| "generatedName"
	| "nameContains"
	| "unverifiedBot"
	| "verify"
	| "roleId"
	| "directMessage"
	| "alertChannelId"
	| "hardAction"
>;

/**
 * The tone of a rule's "WolfStar" tags: a rule that ends the join is a danger,
 * one that flags the member, who then passes the stages for the flagged ones,
 * is the brand's, and one that
 * only tells or tags is a warning.
 */
export function verificationRuleTone(
	rule: Pick<RuleShape, "hardAction" | "verify">,
): VerificationTone {
	if (rule.hardAction !== null) return "error";
	return rule.verify ? "primary" : "warning";
}

function roleLabel(id: string, names: VerificationNames, text: VerificationText): string {
	return `@${names.role(id) ?? text.ts("guild_settings.verification.rules.unknown_role")}`;
}

function channelLabel(id: string, names: VerificationNames, text: VerificationText): string {
	return `#${names.channel(id) ?? text.ts("guild_settings.verification.rules.unknown_channel")}`;
}

/** The "When the account has" tags of a rule card. */
export function verificationConditionChips(rule: RuleShape, text: VerificationText): string[] {
	const chips: string[] = [];
	if (rule.accountAgeMax !== null) {
		chips.push(
			text.tc("guild_settings.verification.chips.account_age", {
				count: accountAgeDays(rule.accountAgeMax),
			}),
		);
	}
	if (rule.defaultAvatar) chips.push(text.ts("guild_settings.verification.chips.default_avatar"));
	if (rule.generatedName) chips.push(text.ts("guild_settings.verification.chips.generated_name"));
	if (rule.nameContains !== null) {
		chips.push(
			text.ts("guild_settings.verification.chips.name_contains", { text: rule.nameContains }),
		);
	}
	if (rule.unverifiedBot) chips.push(text.ts("guild_settings.verification.chips.unverified_bot"));
	return chips;
}

/** The "WolfStar" tags of a rule card. */
export function verificationActionChips(
	rule: RuleShape,
	text: VerificationText,
	names: VerificationNames,
): string[] {
	const chips: string[] = [];
	if (rule.verify) chips.push(text.ts("guild_settings.verification.chips.flag"));
	if (rule.roleId !== null) chips.push(roleLabel(rule.roleId, names, text));
	if (rule.directMessage) chips.push(text.ts("guild_settings.verification.chips.direct_message"));
	if (rule.alertChannelId !== null) {
		chips.push(
			text.ts("guild_settings.verification.chips.alert", {
				channel: channelLabel(rule.alertChannelId, names, text),
			}),
		);
	}
	if (rule.hardAction === "Kick") chips.push(text.ts("guild_settings.verification.chips.kick"));
	if (rule.hardAction === "Ban") chips.push(text.ts("guild_settings.verification.chips.ban"));
	return chips;
}

function joinList(items: string[], locale: string): string {
	return new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(items);
}

/**
 * The sentence under the editor that says what the rule does, as the design
 * writes it: "A member who joins with an account younger than 7 days is flagged
 * and is told why in a DM, and #mod-chat is alerted." What
 * the rule does not set yet reads as an ellipsis.
 */
export function verificationRuleSummary(
	rule: RuleShape,
	text: VerificationText,
	names: VerificationNames,
	locale: string,
): string {
	const when: string[] = [];
	if (rule.accountAgeMax !== null) {
		when.push(
			text.tc("guild_settings.verification.summary.account_age", {
				count: accountAgeDays(rule.accountAgeMax),
			}),
		);
	}
	if (rule.defaultAvatar)
		when.push(text.ts("guild_settings.verification.summary.default_avatar"));
	if (rule.generatedName)
		when.push(text.ts("guild_settings.verification.summary.generated_name"));
	if (rule.nameContains) {
		when.push(
			text.ts("guild_settings.verification.summary.name_contains", {
				text: rule.nameContains,
			}),
		);
	}
	if (rule.unverifiedBot)
		when.push(text.ts("guild_settings.verification.summary.unverified_bot"));

	const then: string[] = [];
	if (rule.hardAction === "Kick") then.push(text.ts("guild_settings.verification.summary.kick"));
	if (rule.hardAction === "Ban") then.push(text.ts("guild_settings.verification.summary.ban"));
	if (rule.verify) then.push(text.ts("guild_settings.verification.summary.flag"));
	if (rule.roleId !== null) {
		then.push(
			text.ts("guild_settings.verification.summary.role", {
				role: roleLabel(rule.roleId, names, text),
			}),
		);
	}
	if (rule.directMessage)
		then.push(text.ts("guild_settings.verification.summary.direct_message"));

	const params = {
		actions: then.length > 0 ? joinList(then, locale) : "…",
		conditions: when.length > 0 ? joinList(when, locale) : "…",
	};
	if (rule.alertChannelId === null)
		return text.ts("guild_settings.verification.summary.sentence", params);
	return text.ts("guild_settings.verification.summary.sentence_alert", {
		...params,
		channel: channelLabel(rule.alertChannelId, names, text),
	});
}

/**
 * What the rule editor holds while it is filled in. The boxes are kept apart
 * from their values, so a box ticked before its field is filled stays ticked.
 */
export interface VerificationRuleDraft {
	name: string;
	enabled: boolean;
	accountAge: boolean;
	/** Whole days; `null` while the field is empty. */
	accountAgeDays: number | null;
	defaultAvatar: boolean;
	generatedName: boolean;
	nameContains: boolean;
	nameContainsText: string;
	unverifiedBot: boolean;
	verify: boolean;
	giveRole: boolean;
	roleId: string | null;
	directMessage: boolean;
	alert: boolean;
	alertChannelId: string | null;
	hardAction: VerificationHardAction | null;
}

/** The days a new rule's age box starts with, as the design's does. */
const VERIFICATION_DEFAULT_AGE_DAYS = 7;

/**
 * A new rule, as the design opens it: the account age ticked at 7 days, a
 * direct message, and the flag when the guild has a stage that holds the
 * flagged members.
 */
export function createVerificationRuleDraft(canHold: boolean): VerificationRuleDraft {
	return {
		accountAge: true,
		accountAgeDays: VERIFICATION_DEFAULT_AGE_DAYS,
		alert: false,
		alertChannelId: null,
		defaultAvatar: false,
		directMessage: true,
		enabled: true,
		generatedName: false,
		giveRole: false,
		hardAction: null,
		name: "",
		nameContains: false,
		nameContainsText: "",
		roleId: null,
		verify: canHold,
		unverifiedBot: false,
	};
}

export function verificationRuleToDraft(rule: VerificationRuleInput): VerificationRuleDraft {
	return {
		accountAge: rule.accountAgeMax !== null,
		accountAgeDays:
			rule.accountAgeMax === null
				? VERIFICATION_DEFAULT_AGE_DAYS
				: accountAgeDays(rule.accountAgeMax),
		alert: rule.alertChannelId !== null,
		alertChannelId: rule.alertChannelId,
		defaultAvatar: rule.defaultAvatar,
		directMessage: rule.directMessage,
		enabled: rule.enabled,
		generatedName: rule.generatedName,
		giveRole: rule.roleId !== null,
		hardAction: rule.hardAction,
		name: rule.name,
		nameContains: rule.nameContains !== null,
		nameContainsText: rule.nameContains ?? "",
		roleId: rule.roleId,
		verify: rule.verify,
		unverifiedBot: rule.unverifiedBot,
	};
}

/**
 * The rule a draft writes. A ticked age with no number is sent as 0 days and a
 * ticked name text as what was typed, so the validation names the field
 * rather than the rule losing its condition; a role or a channel ticked but
 * not picked is no action yet.
 */
export function verificationDraftToInput(draft: VerificationRuleDraft): VerificationRuleInput {
	return {
		accountAgeMax: draft.accountAge ? accountAgeSeconds(draft.accountAgeDays ?? 0) : null,
		alertChannelId: draft.alert ? draft.alertChannelId : null,
		defaultAvatar: draft.defaultAvatar,
		directMessage: draft.directMessage,
		enabled: draft.enabled,
		generatedName: draft.generatedName,
		hardAction: draft.hardAction,
		name: draft.name.trim(),
		nameContains: draft.nameContains ? draft.nameContainsText.trim() : null,
		roleId: draft.giveRole ? draft.roleId : null,
		verify: draft.verify,
		unverifiedBot: draft.unverifiedBot,
	};
}

/**
 * Ticks or unticks the kick or the ban. Both end the join, so they exclude
 * each other, and ticking one turns off what is done to a member who stays:
 * the flag and the role.
 */
export function toggleVerificationHardAction(
	draft: VerificationRuleDraft,
	action: VerificationHardAction,
): VerificationRuleDraft {
	if (draft.hardAction === action) return { ...draft, hardAction: null };
	return { ...draft, giveRole: false, hardAction: action, verify: false };
}

/** Ticks or unticks the flag; ticked, it drops a kick or a ban. */
export function toggleVerificationHold(draft: VerificationRuleDraft): VerificationRuleDraft {
	const verify = !draft.verify;
	return { ...draft, hardAction: verify ? null : draft.hardAction, verify };
}

/** Ticks or unticks the role; ticked, it drops a kick or a ban. */
export function toggleVerificationRole(draft: VerificationRuleDraft): VerificationRuleDraft {
	const giveRole = !draft.giveRole;
	return { ...draft, giveRole, hardAction: giveRole ? null : draft.hardAction };
}

/**
 * What the days field holds once typed in: its digits only, at most the four
 * of 9999, and `null` when nothing is left.
 */
export function parseVerificationDays(value: string | number | null | undefined): number | null {
	const digits = String(value ?? "")
		.replaceAll(/\D/g, "")
		.slice(0, String(VerificationAccountAgeDays.maximum).length);
	return digits === "" ? null : Number(digits);
}

/** The text of the name condition, cut to its limit as it is typed. */
export function clampVerificationNameText(value: string): string {
	return value.slice(0, VerificationRuleLimits.nameContains);
}

/** The message of each reason the editor refuses a rule. */
export const VERIFICATION_PROBLEM_KEYS: Record<VerificationRuleProblem, string> = {
	accountAge: "guild_settings.verification.problems.account_age",
	actions: "guild_settings.verification.problems.actions",
	noFlaggedStage: "guild_settings.verification.problems.no_flagged_stage",
	conditions: "guild_settings.verification.problems.conditions",
	hardActionConflict: "guild_settings.verification.problems.hard_action_conflict",
	name: "guild_settings.verification.problems.name",
	nameContains: "guild_settings.verification.problems.name_contains",
};

// -----------------------------------------------------------------------------
// The verification page
// -----------------------------------------------------------------------------

/** The page a flagged member opens, as a link and as the design prints it. */
export function verificationVerifyLink(siteUrl: string, guildId: string) {
	const origin = siteUrl.replace(/\/+$/, "");
	const href = `${origin}/verify/${guildId}`;
	return { href, label: href.replace(/^https?:\/\//, "") };
}

// -----------------------------------------------------------------------------
// Trust
// -----------------------------------------------------------------------------

/** The four trust levels, by their name on the page and in the queue. */
export const VERIFICATION_TRUST_KEYS: Record<VerificationTrust, string> = {
	0: "guild_settings.verification.trust.0",
	1: "guild_settings.verification.trust.1",
	2: "guild_settings.verification.trust.2",
	3: "guild_settings.verification.trust.3",
};

/** What each minimum the guild can ask for takes, on the trust check card. */
export const VERIFICATION_MINIMUM_TRUST_HELP_KEYS: Record<1 | 2 | 3, string> = {
	1: "guild_settings.verification.trust_check.levels.1",
	2: "guild_settings.verification.trust_check.levels.2",
	3: "guild_settings.verification.trust_check.levels.3",
};

export const VERIFICATION_TRUST_TONES: Record<VerificationTrust, VerificationTone> = {
	0: "error",
	1: "warning",
	2: "success",
	3: "primary",
};

/** What the verification page tells a member to fix, by what keeps them below. */
export const VERIFICATION_GAP_KEYS: Record<VerificationTrustGap, string> = {
	accountAge: "verify.gaps.account_age",
	avatar: "verify.gaps.avatar",
	badges: "verify.gaps.badges",
	linkedAccount: "verify.gaps.linked_account",
	sharedBan: "verify.gaps.shared_ban",
};

// -----------------------------------------------------------------------------
// The queue
// -----------------------------------------------------------------------------

export const VERIFICATION_STATUS_KEYS: Record<VerificationStatus, string> = {
	Banned: "guild_settings.verification.queue.status.banned",
	Failed: "guild_settings.verification.queue.status.failed",
	Kicked: "guild_settings.verification.queue.status.kicked",
	Left: "guild_settings.verification.queue.status.left",
	Verified: "guild_settings.verification.queue.status.verified",
	Waiting: "guild_settings.verification.queue.status.waiting",
};

export const VERIFICATION_STATUS_TONES: Record<VerificationStatus, VerificationTone> = {
	Banned: "error",
	Failed: "error",
	Kicked: "error",
	Left: "neutral",
	Verified: "success",
	Waiting: "warning",
};

/**
 * What the guard saw on the account, after the rule's name on a row:
 * "default avatar, generated name, no linked accounts".
 */
export function verificationSignals(
	entry: Pick<VerificationQueueEntry, "defaultAvatar" | "generatedName" | "linkedAccounts">,
	text: VerificationText,
): string {
	const signals: string[] = [];
	if (entry.defaultAvatar)
		signals.push(text.ts("guild_settings.verification.queue.signals.default_avatar"));
	if (entry.generatedName)
		signals.push(text.ts("guild_settings.verification.queue.signals.generated_name"));
	signals.push(
		text.tc("guild_settings.verification.queue.signals.linked_accounts", entry.linkedAccounts),
	);
	return signals.join(", ");
}

/**
 * The line under a row that is no longer waiting: "Verified · passed every
 * stage", "Kicked by stella", "Left".
 */
export function verificationDecision(
	entry: Pick<VerificationQueueEntry, "status" | "resolution" | "moderator">,
	text: VerificationText,
): string {
	const status = text.ts(VERIFICATION_STATUS_KEYS[entry.status]);
	switch (entry.resolution) {
		case "Stages":
			return text.ts("guild_settings.verification.queue.decided.stages", { status });
		case "TimeLimit":
			return text.ts("guild_settings.verification.queue.decided.time_limit", { status });
		case "Attempts":
			return text.ts("guild_settings.verification.queue.decided.attempts", { status });
		case "Rule":
			return text.ts("guild_settings.verification.queue.decided.rule", { status });
		case "Moderator":
			return entry.moderator
				? text.ts("guild_settings.verification.queue.decided.moderator", {
						moderator: entry.moderator.displayName || entry.moderator.username,
						status,
					})
				: status;
		default:
			return status;
	}
}

/** How long ago an account was made, in the largest whole unit: "5 days ago". */
export function formatVerificationAgo(timestamp: number, now: number, locale: string): string {
	const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
	const format = new Intl.RelativeTimeFormat(locale, { numeric: "always" });
	if (seconds < 3600) return format.format(-Math.max(1, Math.round(seconds / 60)), "minute");
	if (seconds < 86_400) return format.format(-Math.round(seconds / 3600), "hour");
	if (seconds < 86_400 * 60) return format.format(-Math.round(seconds / 86_400), "day");
	if (seconds < 86_400 * 730) return format.format(-Math.round(seconds / (86_400 * 30)), "month");
	return format.format(-Math.round(seconds / (86_400 * 365)), "year");
}

// -----------------------------------------------------------------------------
// The bot's answers
// -----------------------------------------------------------------------------

/** The codes of the bot's `VerificationFailure`, each worded by the page. */
const VERIFICATION_FAILURE_KEYS: Record<VerificationFailureCode, string> = {
	Expired: "guild_settings.verification.failures.Expired",
	Failed: "guild_settings.verification.failures.Failed",
	InvalidRequest: "guild_settings.verification.failures.InvalidRequest",
	MissingPermissions: "guild_settings.verification.failures.MissingPermissions",
	NoChannel: "guild_settings.verification.failures.NoChannel",
	NotAllowed: "guild_settings.verification.failures.NotAllowed",
	NotMember: "guild_settings.verification.failures.NotMember",
	Refused: "guild_settings.verification.failures.Refused",
	RoleNotManageable: "guild_settings.verification.failures.RoleNotManageable",
	Stale: "guild_settings.verification.failures.Stale",
	UnknownChannel: "guild_settings.verification.failures.UnknownChannel",
	UnknownGuild: "guild_settings.verification.failures.UnknownGuild",
};

/** The message of a failure the bot wrote, or of one the page does not know. */
export function verificationFailureKey(code: VerificationRequestError["code"]): string {
	return code === "unknown"
		? "guild_settings.verification.failures.unknown"
		: VERIFICATION_FAILURE_KEYS[code];
}

/** The message of each reason a rule route refuses a write, besides the problems. */
export const VERIFICATION_RULE_ERROR_KEYS = {
	generic: "guild_settings.verification.rules.errors.generic",
	invalid: "guild_settings.verification.rules.errors.invalid",
	limit: "guild_settings.verification.rules.errors.limit",
	nameTaken: "guild_settings.verification.rules.errors.nameTaken",
	unknown: "guild_settings.verification.rules.errors.unknown",
} as const;

/** The message of anything a rule route refuses a write with. */
export function verificationRuleErrorKey(
	code: VerificationRuleProblem | keyof typeof VERIFICATION_RULE_ERROR_KEYS,
): string {
	return code in VERIFICATION_RULE_ERROR_KEYS
		? VERIFICATION_RULE_ERROR_KEYS[code as keyof typeof VERIFICATION_RULE_ERROR_KEYS]
		: VERIFICATION_PROBLEM_KEYS[code as VerificationRuleProblem];
}

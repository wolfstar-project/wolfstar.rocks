/**
 * The verification of the V7 contract: the rules that stop or flag the members
 * whose account looks like a raid or a spam bot when they join, the queue of
 * the members, the page `/verify/<guild>` where they pass the `Trust` and the
 * `Captcha` stages, and the requests the website writes for the bot
 * (`VerificationRequest`, announced with `NOTIFY verification_request, '<id>'`).
 * The stages themselves are in `verification-stages.ts`.
 *
 * Ported from `projects/database/src/settings/verification/types.ts` in the bot
 * (wolfstar-project/wolfstar, V7). The bot owns the tables and acts on the
 * requests; this file holds what the dashboard, its routes and the
 * verification page share, and nothing here touches the database.
 */
import type { Snowflake } from "discord-api-types/v10";

/** The most rules a guild has, the bot's `MaximumVerificationRules`. */
export const MaximumVerificationRules = 10;

/** The longest texts, in characters. */
export const VerificationRuleLimits = {
	/** The name of a rule, 1 to 32. */
	ruleName: 32,
	/** The text the `nameContains` condition looks for, 1 to 32. */
	nameContains: 32,
	/** The direct message to a stopped member; empty means the bot's own text. */
	directMessage: 500,
	/** The reason of a kick asked from the queue. */
	reason: 500,
} as const;

/**
 * The account age of a rule, which the dashboard edits in days and the bot
 * stores in seconds (`accountAgeMax`).
 */
export const VerificationAccountAgeDays = { minimum: 1, maximum: 9999 } as const;

/** Seconds in a day, for the conversions of the editor. */
export const SecondsPerDay = 86_400;

/**
 * The trust the verification page measures, from `0` (not trusted) to `3` (very
 * trusted), and the lowest a guild can ask for (`verificationMinimumTrust`).
 */
export const VerificationTrustLevels = [0, 1, 2, 3] as const;
export type VerificationTrust = (typeof VerificationTrustLevels)[number];
export const VerificationMinimumTrustLevels = [
	1, 2, 3,
] as const satisfies readonly VerificationTrust[];

/** What a rule does that ends the join, the `VerificationHardAction` enum. */
export const VerificationHardActions = ["Kick", "Ban"] as const;
export type VerificationHardAction = (typeof VerificationHardActions)[number];

/** Where a member is now, the `VerificationStatus` enum. */
export type VerificationStatus = "Waiting" | "Verified" | "Failed" | "Kicked" | "Banned" | "Left";

/**
 * What decided where a member is now, the `VerificationResolution` enum: the
 * rule (a kick or a ban at once), the stages they passed, the time limit or the
 * attempts of one, or a moderator. `null` while they wait, and when they left.
 */
export type VerificationResolution = "Rule" | "Stages" | "TimeLimit" | "Attempts" | "Moderator";

/** What the website asks the bot to do, the `VerificationRequestKind` enum. */
export type VerificationRequestKind = "Trust" | "Captcha" | "Verify" | "Kick" | "PostMessage";

/**
 * A rule as the dashboard edits it: every condition it sets must match a
 * member who joins, and then every action it sets is taken. A rule sets at
 * least one condition and one action; `Kick` and `Ban` end the join, so a rule
 * with a hard action neither flags the member nor gives a role.
 */
export interface VerificationRuleInput {
	name: string;
	enabled: boolean;
	/** Matches an account created less than this many seconds ago. */
	accountAgeMax: number | null;
	/** Matches an account with no avatar of its own. */
	defaultAvatar: boolean;
	/** Matches an account whose name looks generated. */
	generatedName: boolean;
	/** Matches an account whose username or global name has this text. */
	nameContains: string | null;
	/** Matches an app account that is not a verified bot. */
	unverifiedBot: boolean;
	/** Flags the member: they also pass the stages for the flagged members. */
	verify: boolean;
	roleId: Snowflake | null;
	directMessage: boolean;
	alertChannelId: Snowflake | null;
	hardAction: VerificationHardAction | null;
}

/** A rule as it is stored. */
export interface VerificationRule extends VerificationRuleInput {
	id: string;
	/** In milliseconds. */
	createdAt: number;
}

/**
 * `GET /api/guilds/:guild/verification/rules` and the body of the rule routes'
 * answers. `POST` takes a {@link VerificationRuleInput} and answers the rule;
 * `PATCH …/rules/:rule` takes a partial input; `DELETE` answers `204`.
 */
export interface VerificationRulesResponse {
	rules: VerificationRule[];
}

/**
 * Why the editor or the routes refuse a rule, in the order the editor shows
 * them: no name, no condition, an account age that is not 1 to 9999 days, a
 * name text that is empty or too long, no action, and the verification asked
 * for while no stage that is on holds the flagged members (the editor's own
 * check: the stage may be written next, so the routes do not refuse it).
 */
export type VerificationRuleProblem =
	| "name"
	| "conditions"
	| "accountAge"
	| "nameContains"
	| "actions"
	| "hardActionConflict"
	| "noFlaggedStage";

/** The member a queue row is about, as the bot's member lookups resolve them. */
export interface VerificationQueueMember {
	id: Snowflake;
	username: string;
	displayName: string;
	/** A CDN URL, or `null` for the default avatar. */
	avatarUrl: string | null;
}

/** A row of the queue: a member in one stay. */
export interface VerificationQueueEntry {
	id: string;
	member: VerificationQueueMember;
	/** Whether a rule flagged or stopped them; the others only take the stages for everybody. */
	flagged: boolean;
	ruleId: string | null;
	/** `null` when no rule flagged them. */
	ruleName: string | null;
	/** The stage they are on, or the last one they were on. */
	stageName: string | null;
	status: VerificationStatus;
	resolution: VerificationResolution | null;
	/** The moderator who decided, when one did. */
	moderator: VerificationQueueMember | null;
	caseId: number | null;
	/** The signals the rule saw, when one did. In milliseconds. */
	accountCreatedAt: number | null;
	defaultAvatar: boolean;
	generatedName: boolean;
	/** What the verification page measured, when they passed a `Trust` stage. */
	trust: VerificationTrust | null;
	linkedAccounts: number;
	/** In milliseconds. */
	createdAt: number;
	expiresAt: number | null;
	resolvedAt: number | null;
}

/** The filters of the queue; `all` is every status. */
export const VerificationQueueFilters = [
	"Waiting",
	"Verified",
	"Failed",
	"Kicked",
	"Banned",
	"all",
] as const;
export type VerificationQueueFilter = (typeof VerificationQueueFilters)[number];

/**
 * `GET /api/guilds/:guild/verification/members?status=<filter>&cursor=<cursor>`:
 * a page of the rows of the last 7 days, newest first, and the counts of the
 * same 7 days by filter (`Left` counts in `all` only). The `Waiting` filter
 * puts the flagged members first. `waiting` counts every member who waits now,
 * however long ago they joined.
 */
export interface VerificationQueuePage {
	entries: VerificationQueueEntry[];
	nextCursor: string | null;
	counts: Record<VerificationQueueFilter, number>;
	waiting: number;
}

/**
 * `POST /api/guilds/:guild/verification/requests`: what a moderator asks for.
 * `Verify` and `Kick` name the row of the queue (`memberRowId`) the member
 * waits on; `Kick` may give a reason. Answers `{ id }` with `202`.
 */
export type VerificationModeratorRequestBody =
	| { kind: "Verify"; memberRowId: string }
	| { kind: "Kick"; memberRowId: string; reason?: string };

/**
 * The codes of the bot's `VerificationFailureCodes`, which it writes first in
 * the `error` column of a request it could not do.
 */
export const VerificationFailureCodes = [
	"InvalidRequest",
	"UnknownGuild",
	"NotMember",
	"Stale",
	"Expired",
	"MissingPermissions",
	"NotAllowed",
	"RoleNotManageable",
	"NoChannel",
	"UnknownChannel",
	"Refused",
	"Failed",
] as const;
export type VerificationFailureCode = (typeof VerificationFailureCodes)[number];

/**
 * Why the bot could not do a request, from the `error` column it writes as
 * `<code>: <detail>`, or `unknown` for a code the website does not know.
 */
export interface VerificationRequestError {
	code: VerificationFailureCode | "unknown";
	detail: string;
}

/**
 * `GET /api/guilds/:guild/verification/requests/:request` and
 * `GET /api/verify/:guild/requests/:request`: whether the bot has done a
 * request yet, and why it could not when it could not.
 */
export interface VerificationRequestState {
	id: string;
	kind: VerificationRequestKind;
	processed: boolean;
	error: VerificationRequestError | null;
}

/**
 * What keeps an account below a trust level, which the verification page
 * names so the member knows what to fix: an account younger than the age of
 * the rule that flagged them, on the shared ban list, with no linked account
 * (only when the guild reads them), with no public badge, or with the default
 * avatar.
 */
export type VerificationTrustGap =
	| "accountAge"
	| "sharedBan"
	| "linkedAccount"
	| "badges"
	| "avatar";

/** Where the member who opens the verification page stands. */
export type VerificationVerifyState =
	/** The verification of the guild is off, or the bot is not there. */
	| "unavailable"
	/** The member has nothing to pass in this stay. */
	| "notStopped"
	| "waiting"
	| "verified"
	| "failed"
	| "kicked"
	| "banned"
	| "left";

/** A stage the member passes on the page: the row that waits, and the stage it waits on. */
interface VerificationPageStage {
	memberRowId: string;
	stageId: string;
	stageName: string;
	/** When the time of the stage runs out, in milliseconds; `null` with no time limit. */
	expiresAt: number | null;
	/** The public Turnstile site key when the stage asks for a captcha; `null` when the site has none. */
	captchaSiteKey: string | null;
}

/** What a member who waits has to do next. */
export type VerificationVerifyStep =
	/** Reach the trust the guild asks for. */
	| (VerificationPageStage & {
			kind: "trust";
			/** Whether the guild asks for a captcha too. */
			captcha: boolean;
			minimumTrust: VerificationTrust;
			/** `missing` is what keeps the trust below the minimum, empty when it is enough. */
			trust: {
				level: VerificationTrust;
				linkedAccounts: number;
				missing: VerificationTrustGap[];
			};
			/** The guild reads linked accounts and the sign-in has not granted `connections`. */
			needsConnections: boolean;
	  })
	/** Solve a captcha. */
	| (VerificationPageStage & { kind: "captcha" })
	/** Complete Discord's own onboarding, which the stage waits for. */
	| { kind: "nativeOnboarding"; stageName: string }
	/** Press the button of the verification message in the server. */
	| { kind: "discord"; stageName: string | null };

/** The guild and what its page reads, which every answer of the page has. */
interface VerificationVerifyGuild {
	guild: { id: Snowflake; name: string; iconUrl: string | null };
	checks: { captcha: boolean; connections: boolean; sharedBans: boolean };
}

/** `GET /api/verify/:guild` (signed in): where the member stands, and what they do next. */
export type VerificationVerifyPage = VerificationVerifyGuild & { signedIn: true } & (
		| { state: "waiting"; step: VerificationVerifyStep }
		| { state: Exclude<VerificationVerifyState, "waiting"> }
	);

/**
 * `GET /api/verify/:guild` for a visitor who is not signed in: only what the
 * sign-in card shows, the guild and what its page checks (so the sign-in can
 * ask for `connections` at once). A guild the bot is not in answers `404`.
 */
export type VerificationVerifyGuestPage = VerificationVerifyGuild & { signedIn: false };

/** What `GET /api/verify/:guild` answers, signed in or not; tell them apart with `signedIn`. */
export type VerificationVerifyResponse = VerificationVerifyPage | VerificationVerifyGuestPage;

/**
 * `POST /api/verify/:guild`: the row and the stage the page showed, and the
 * Turnstile token when the stage asks for a captcha. Answers `{ id }` of the
 * `Trust` or `Captcha` request with `202`, `409` when the member no longer
 * waits at that stage, or `403` and a `VerificationTrustGap`-bearing message
 * when the trust is too low.
 */
export interface VerificationVerifyBody {
	memberRowId: string;
	stageId: string;
	turnstileToken?: string;
}

/** The checks of {@link validateVerificationRule} that depend on the guild. */
export interface VerificationRuleValidationOptions {
	/**
	 * Whether a stage that is on holds the flagged members. Only `false` refuses
	 * a rule that flags them (`noFlaggedStage`); leave it out on the server, where
	 * the stage may be written after the rule.
	 */
	canHold?: boolean;
}

function hasVerificationCondition(input: VerificationRuleInput): boolean {
	return (
		input.accountAgeMax !== null ||
		input.defaultAvatar ||
		input.generatedName ||
		input.nameContains !== null ||
		input.unverifiedBot
	);
}

function hasVerificationAction(input: VerificationRuleInput): boolean {
	return (
		input.verify ||
		input.roleId !== null ||
		input.directMessage ||
		input.alertChannelId !== null ||
		input.hardAction !== null
	);
}

function isVerificationAccountAge(seconds: number): boolean {
	return (
		Number.isSafeInteger(seconds) &&
		seconds >= VerificationAccountAgeDays.minimum * SecondsPerDay &&
		seconds <= VerificationAccountAgeDays.maximum * SecondsPerDay
	);
}

function isVerificationText(value: string, maximum: number): boolean {
	const length = value.trim().length;
	return length > 0 && length <= maximum;
}

/**
 * The first reason to refuse a rule, in the order of
 * {@link VerificationRuleProblem}, or `null` when the rule can be saved. The
 * editor and the routes share it; only the editor passes `canHold`.
 */
export function validateVerificationRule(
	input: VerificationRuleInput,
	options: VerificationRuleValidationOptions = {},
): VerificationRuleProblem | null {
	if (!isVerificationText(input.name, VerificationRuleLimits.ruleName)) return "name";
	if (!hasVerificationCondition(input)) return "conditions";
	if (input.accountAgeMax !== null && !isVerificationAccountAge(input.accountAgeMax)) {
		return "accountAge";
	}
	if (
		input.nameContains !== null &&
		!isVerificationText(input.nameContains, VerificationRuleLimits.nameContains)
	) {
		return "nameContains";
	}
	if (!hasVerificationAction(input)) return "actions";
	if (input.hardAction !== null && (input.verify || input.roleId !== null)) {
		return "hardActionConflict";
	}
	if (options.canHold === false && input.verify) return "noFlaggedStage";
	return null;
}

/** The account age of a rule in whole days, from the seconds the bot stores. */
export function accountAgeDays(seconds: number): number {
	return Math.round(seconds / SecondsPerDay);
}

/** The seconds the bot stores for an account age of whole days. */
export function accountAgeSeconds(days: number): number {
	return Math.round(days) * SecondsPerDay;
}

/**
 * Reads the `error` column of a request, `<code>: <detail>`. A code the
 * website does not know reads as `unknown`, with the whole text as its detail.
 */
export function parseVerificationRequestError(error: string): VerificationRequestError {
	const separator = error.indexOf(": ");
	const text = separator === -1 ? error : error.slice(0, separator);
	const code = VerificationFailureCodes.find((known) => known === text);
	if (code === undefined) return { code: "unknown", detail: error };
	return { code, detail: separator === -1 ? "" : error.slice(separator + 2) };
}

/**
 * The Discord OAuth scope that lets the verification page count the linked
 * accounts of a member (`GET /users/@me/connections`). A sign-in asks for it
 * only from the verification page of a guild that reads them.
 */
export const VerificationConnectionsScope = "connections";

/**
 * The Anti-Nuke: stops a member or an app that, in a short time, deletes
 * channels or roles, bans or kicks members, makes webhooks, touches the
 * expressions, adds apps or changes the server.
 *
 * Ported from the bot's `projects/database/src/settings/antinuke/types.ts` and
 * `projects/bot/src/lib/moderation/antinuke/trust.ts`, whose limits and rules it
 * keeps. A category with no row uses the default the bot keeps and never writes.
 */

import { isSnowflake } from "./snowflake";

// #region Categories and punishments

/** The kinds of action the Anti-Nuke counts, in the order the bot lists them. */
export const ANTI_NUKE_CATEGORIES = [
	"Channels",
	"Roles",
	"Members",
	"Webhooks",
	"Expressions",
	"Bots",
	"Server",
] as const;
export type AntiNukeCategory = (typeof ANTI_NUKE_CATEGORIES)[number];

/** What the Anti-Nuke does to who crossed a threshold, the mildest first. */
export const ANTI_NUKE_PUNISHMENTS = ["StripRoles", "Timeout", "Kick", "Ban"] as const;
export type AntiNukePunishment = (typeof ANTI_NUKE_PUNISHMENTS)[number];

/** What the bot managed to do about an incident. */
export const ANTI_NUKE_OUTCOMES = ["Punished", "Failed", "Reported"] as const;
export type AntiNukeOutcome = (typeof ANTI_NUKE_OUTCOMES)[number];

/** How a trusted user closed an incident. */
export const ANTI_NUKE_RESOLUTIONS = ["RolesReturned", "Dismissed"] as const;
export type AntiNukeResolution = (typeof ANTI_NUKE_RESOLUTIONS)[number];

export function isAntiNukeCategory(value: unknown): value is AntiNukeCategory {
	return typeof value === "string" && (ANTI_NUKE_CATEGORIES as readonly string[]).includes(value);
}

// #endregion

// #region Policies

/** How a server treats one category: how many actions within how many seconds cross it, and what follows. */
export interface AntiNukePolicy {
	category: AntiNukeCategory;
	enabled: boolean;
	/** How many actions within the window cross the threshold. */
	threshold: number;
	/** The window the actions are counted in, in seconds. */
	window: number;
	punishment: AntiNukePunishment;
	/** How long a timeout lasts, in seconds; `null` for every other punishment. */
	duration: number | null;
}

/** What a policy write carries: the category is the path's. */
export type AntiNukePolicyData = Omit<AntiNukePolicy, "category">;

/** A policy with the mark of where it came from: the row of the server, or the default of the bot. */
export interface AntiNukePolicyView extends AntiNukePolicy {
	isDefault: boolean;
}

/** The bot's `AntiNukeThresholdLimits`. */
export const ANTI_NUKE_THRESHOLD = { maximum: 100, minimum: 1 } as const;
/** The bot's `AntiNukeWindowLimits`, in seconds. */
export const ANTI_NUKE_WINDOW = { maximum: 3600, minimum: 10 } as const;
/** The bot's `AntiNukeTimeoutLimits`, in seconds: a minute to 28 days. */
export const ANTI_NUKE_TIMEOUT = { maximum: 2_419_200, minimum: 60 } as const;

/** The most immune users, and the most immune roles, a server has (`MaximumAntiNukeImmuneEntries`). */
export const MAXIMUM_ANTI_NUKE_IMMUNE_ENTRIES = 25;

/** How long the bot keeps an incident, in days. */
export const ANTI_NUKE_INCIDENT_DAYS = 90;

/**
 * The policy of a category a server did not set, which the bot keeps and never
 * writes, so a change reaches every server (`DefaultAntiNukePolicies`).
 */
export const DEFAULT_ANTI_NUKE_POLICIES: Readonly<Record<AntiNukeCategory, AntiNukePolicy>> = {
	Bots: {
		category: "Bots",
		duration: null,
		enabled: false,
		punishment: "Kick",
		threshold: 1,
		window: 60,
	},
	Channels: {
		category: "Channels",
		duration: null,
		enabled: true,
		punishment: "StripRoles",
		threshold: 4,
		window: 60,
	},
	Expressions: {
		category: "Expressions",
		duration: null,
		enabled: true,
		punishment: "StripRoles",
		threshold: 6,
		window: 60,
	},
	Members: {
		category: "Members",
		duration: null,
		enabled: true,
		punishment: "StripRoles",
		threshold: 10,
		window: 60,
	},
	Roles: {
		category: "Roles",
		duration: null,
		enabled: true,
		punishment: "StripRoles",
		threshold: 4,
		window: 60,
	},
	Server: {
		category: "Server",
		duration: null,
		enabled: true,
		punishment: "StripRoles",
		threshold: 3,
		window: 60,
	},
	Webhooks: {
		category: "Webhooks",
		duration: null,
		enabled: true,
		punishment: "StripRoles",
		threshold: 4,
		window: 60,
	},
};

function withOrigin(policy: AntiNukePolicy, isDefault: boolean): AntiNukePolicyView {
	return { ...policy, isDefault };
}

/**
 * Every category with the policy it has: the row of the server, else the
 * default, marked as such. The order is the bot's.
 */
export function resolveAntiNukePolicies(rows: readonly AntiNukePolicy[]): AntiNukePolicyView[] {
	const byCategory = new Map(rows.map((policy) => [policy.category, policy]));
	return ANTI_NUKE_CATEGORIES.map((category): AntiNukePolicyView => {
		const row = byCategory.get(category);
		return row === undefined
			? withOrigin(DEFAULT_ANTI_NUKE_POLICIES[category], true)
			: withOrigin(row, false);
	});
}

export type AntiNukeParseResult<T> =
	| { data: T; errors?: never }
	| { data?: never; errors: string[] };

function wholeNumberIn(
	value: unknown,
	range: { maximum: number; minimum: number },
): value is number {
	return (
		Number.isInteger(value) &&
		(value as number) >= range.minimum &&
		(value as number) <= range.maximum
	);
}

/**
 * Reads the body of a policy write: `enabled`, `threshold`, `window`,
 * `punishment`, and `duration` (seconds) only for a `Timeout`. A `duration` on
 * another punishment is refused rather than dropped, so a form that sends one
 * learns that it does nothing; the bot keeps `null` there.
 */
export function parseAntiNukePolicyData(body: unknown): AntiNukeParseResult<AntiNukePolicyData> {
	const fields =
		typeof body === "object" && body !== null && !Array.isArray(body)
			? (body as Record<string, unknown>)
			: {};
	const { duration, enabled, punishment, threshold, window } = fields;
	const errors: string[] = [];

	if (typeof enabled !== "boolean") errors.push("enabled: Expected a boolean.");
	if (!wholeNumberIn(threshold, ANTI_NUKE_THRESHOLD)) {
		errors.push(
			`threshold: Expected a whole number from ${ANTI_NUKE_THRESHOLD.minimum} to ${ANTI_NUKE_THRESHOLD.maximum}.`,
		);
	}
	if (!wholeNumberIn(window, ANTI_NUKE_WINDOW)) {
		errors.push(
			`window: Expected a whole number of seconds from ${ANTI_NUKE_WINDOW.minimum} to ${ANTI_NUKE_WINDOW.maximum}.`,
		);
	}
	if (
		typeof punishment !== "string" ||
		!(ANTI_NUKE_PUNISHMENTS as readonly string[]).includes(punishment)
	) {
		errors.push(`punishment: Expected one of ${ANTI_NUKE_PUNISHMENTS.join(", ")}.`);
	} else if (punishment === "Timeout") {
		if (!wholeNumberIn(duration, ANTI_NUKE_TIMEOUT)) {
			errors.push(
				`duration: Expected a whole number of seconds from ${ANTI_NUKE_TIMEOUT.minimum} to ${ANTI_NUKE_TIMEOUT.maximum}.`,
			);
		}
	} else if (duration !== null && duration !== undefined) {
		errors.push("duration: Only a Timeout has a duration.");
	}

	if (errors.length > 0) return { errors };
	return {
		data: {
			duration: punishment === "Timeout" ? (duration as number) : null,
			enabled: enabled as boolean,
			punishment: punishment as AntiNukePunishment,
			threshold: threshold as number,
			window: window as number,
		},
	};
}

/** Whether a policy says what the bot's default of its category says. */
export function isDefaultAntiNukePolicy(policy: AntiNukePolicy): boolean {
	const fallback = DEFAULT_ANTI_NUKE_POLICIES[policy.category];
	return (
		policy.enabled === fallback.enabled &&
		policy.threshold === fallback.threshold &&
		policy.window === fallback.window &&
		policy.punishment === fallback.punishment &&
		policy.duration === fallback.duration
	);
}

// #endregion

// #region Trust

/** What the trust of a user is read from: the two lists of the Anti-Nuke's settings. */
export interface AntiNukeTrustSettings {
	antiNukeImmuneUsers: readonly string[];
	antiNukeImmuneRoles: readonly string[];
}

/**
 * Whether a user may change the Anti-Nuke of a server: its settings and its
 * policies. Only the owner and the immune users may: an administrator is who
 * the guard is against, and could otherwise turn it off a minute before.
 */
export function isAntiNukeTrusted(
	settings: Pick<AntiNukeTrustSettings, "antiNukeImmuneUsers">,
	ownerId: string | null,
	userId: string,
): boolean {
	return userId === ownerId || settings.antiNukeImmuneUsers.includes(userId);
}

/**
 * The settings only the owner changes, among the ones a trusted user changes:
 * an immune user cannot make others immune, nor take somebody out of the lists.
 */
export const ANTI_NUKE_OWNER_ONLY_KEYS = ["antiNukeImmuneUsers", "antiNukeImmuneRoles"] as const;

/** Whether a key of the settings is one of the Anti-Nuke. */
export function isAntiNukeSettingKey(key: string): boolean {
	return key.startsWith("antiNuke");
}

/** Why a user may not write: they are not trusted, or the keys are the owner's alone. */
export type AntiNukeWriteDenial = "notTrusted" | "ownerOnly";

/**
 * Why a user may not write some keys of the settings: one of the Anti-Nuke when
 * they are not trusted, an immune list when they are not the owner. `null`
 * when they may, and when none of the keys is the Anti-Nuke's.
 *
 * @param keys The keys of the settings the write changes.
 * @param settings The Anti-Nuke's settings as the database has them now.
 */
export function getAntiNukeWriteDenial(
	keys: readonly string[],
	settings: Pick<AntiNukeTrustSettings, "antiNukeImmuneUsers">,
	ownerId: string | null,
	userId: string,
): AntiNukeWriteDenial | null {
	const own = keys.filter(isAntiNukeSettingKey);
	if (own.length === 0) return null;
	if (!isAntiNukeTrusted(settings, ownerId, userId)) return "notTrusted";
	if (
		userId !== ownerId &&
		own.some((key) => (ANTI_NUKE_OWNER_ONLY_KEYS as readonly string[]).includes(key))
	) {
		return "ownerOnly";
	}
	return null;
}

/** What a user may do with the Anti-Nuke of a server, for the page to show. */
export interface AntiNukeAccess {
	/** Changes the settings and the policies: the owner and the immune users. */
	canEdit: boolean;
	/** Changes who is immune: the owner. */
	canEditImmune: boolean;
	/** Why they cannot edit: set when `canEdit` is false. */
	reason: "notTrusted" | null;
}

export function resolveAntiNukeAccess(
	settings: Pick<AntiNukeTrustSettings, "antiNukeImmuneUsers">,
	ownerId: string | null,
	userId: string | null | undefined,
): AntiNukeAccess {
	if (!userId) return { canEdit: false, canEditImmune: false, reason: "notTrusted" };
	const canEdit = isAntiNukeTrusted(settings, ownerId, userId);
	return {
		canEdit,
		canEditImmune: userId === ownerId,
		reason: canEdit ? null : "notTrusted",
	};
}

// #endregion

// #region Incidents

/** An action of an incident, as the bot keeps it (`AntiNukeIncidentEntry`). */
export interface AntiNukeIncidentEntry {
	/** The audit log entry's ID, or the case's for an action the bot took for a moderator. */
	id: string;
	/** The `AuditLogEvent` of the action. */
	action: number;
	targetId: string | null;
	/** What the executor named the target: text of an attacker, never markup. */
	targetName: string | null;
	/** When the bot learned of it, in milliseconds. */
	at: number;
}

/** The most entries an incident lists; the ones after are counted, not listed. */
export const MAXIMUM_ANTI_NUKE_INCIDENT_ENTRIES = 50;

/** An incident, as the incidents route answers. */
export interface AntiNukeIncidentView {
	id: string;
	executorId: string;
	category: AntiNukeCategory;
	punishment: AntiNukePunishment | null;
	outcome: AntiNukeOutcome;
	detail: string | null;
	entries: AntiNukeIncidentEntry[];
	/** The true total of actions: never `entries.length`, which stops at 50. */
	actionCount: number;
	takenRoles: string[];
	caseId: number | null;
	resolution: AntiNukeResolution | null;
	resolvedBy: string | null;
	/** UTC, as an ISO 8601 text. */
	createdAt: string;
	resolvedAt: string | null;
}

/** Who an incident names: the executor, and who closed it. A name is Discord's, and shown as text. */
export interface AntiNukeMember {
	id: string;
	displayName: string;
	avatarUrl: string | null;
}

/** The page of the incidents the route answers: the newest first, and where the next page starts. */
export interface AntiNukeIncidentPage {
	incidents: AntiNukeIncidentView[];
	/** The ID to pass as `before` for the next page; `null` on the last. */
	nextBefore: string | null;
	/** The members the page names, by ID; one the server cannot find is missing. */
	members: Record<string, AntiNukeMember>;
}

export const ANTI_NUKE_INCIDENT_PAGE_SIZE = { default: 20, maximum: 50 } as const;

/**
 * Reads what the `entries` column holds. The bot writes it, so a value that is
 * not what it writes is dropped entry by entry rather than trusted.
 */
export function readAntiNukeIncidentEntries(value: unknown): AntiNukeIncidentEntry[] {
	if (!Array.isArray(value)) return [];

	const entries: AntiNukeIncidentEntry[] = [];
	for (const item of value.slice(0, MAXIMUM_ANTI_NUKE_INCIDENT_ENTRIES)) {
		if (typeof item !== "object" || item === null) continue;
		const { action, at, id, targetId, targetName } = item as Record<string, unknown>;
		if (typeof id !== "string" || typeof action !== "number" || typeof at !== "number")
			continue;
		entries.push({
			action,
			at,
			id,
			targetId: typeof targetId === "string" && isSnowflake(targetId) ? targetId : null,
			targetName: typeof targetName === "string" ? targetName : null,
		});
	}
	return entries;
}

/** An incident is open until a trusted user returns the roles or dismisses it. */
export function isAntiNukeIncidentOpen(
	incident: Pick<AntiNukeIncidentView, "resolution">,
): boolean {
	return incident.resolution === null;
}

// #endregion

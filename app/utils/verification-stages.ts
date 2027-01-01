import type {
	VerificationBlocker,
	VerificationStage,
	VerificationStageProblem,
	VerificationVerdict,
} from "#shared/utils/verification-stages";
import { VERIFICATION_STAGE_PROBLEM_KEYS } from "./verification-stage-draft";

/**
 * The words of the stages of the Verification section, built from a stage, a blocker or a
 * verdict. Nothing here reads a store: the translations and the names of the
 * roles and channels are handed in, so every helper is tested with plain
 * values.
 */

/** The translation calls of `useI18n()` the helpers need, and the locale's way to join a list. */
export interface VerificationStageText {
	ts: (key: string, params?: Record<string, string | number>) => string;
	tc: (key: string, params: number | Record<string, string | number>) => string;
	/** "a, b and c" in the reader's language. */
	list: (items: string[]) => string;
}

/** The names of the roles and channels a stage names, or `null` when they are gone. */
export interface VerificationStageNames {
	role: (id: string) => string | null;
	channel: (id: string) => string | null;
}

/** The tones of the design's tags; the colours are the theme's tokens. */
type VerificationStageTone = "error" | "warning" | "neutral";

export interface VerificationChip {
	text: string;
	tone: VerificationStageTone;
}

const SecondsPerMinute = 60;
const SecondsPerHour = 3600;
const SecondsPerDay = 86_400;

/**
 * A duration in its largest whole unit: 600 seconds is "10 min", 7200 is
 * "2 h". One that fits no whole hour or day stays in minutes, rounded up.
 */
export function formatVerificationDuration(seconds: number, text: VerificationStageText): string {
	if (seconds % SecondsPerDay === 0) {
		return text.tc("guild_settings.verification_stages.duration.days", seconds / SecondsPerDay);
	}
	if (seconds % SecondsPerHour === 0) {
		return text.tc(
			"guild_settings.verification_stages.duration.hours",
			seconds / SecondsPerHour,
		);
	}
	return text.tc(
		"guild_settings.verification_stages.duration.minutes",
		Math.ceil(seconds / SecondsPerMinute),
	);
}

function roleName(id: string, text: VerificationStageText, names: VerificationStageNames): string {
	return `@${names.role(id) ?? text.ts("guild_settings.verification_stages.unknown_role")}`;
}

function channelName(
	id: string,
	text: VerificationStageText,
	names: VerificationStageNames,
): string {
	return `#${names.channel(id) ?? text.ts("guild_settings.verification_stages.unknown_channel")}`;
}

type ChipStage = Pick<
	VerificationStage,
	"audience" | "trigger" | "challenge" | "roleId" | "failureAction" | "failureTimeout"
>;

function failureChip(stage: ChipStage, text: VerificationStageText): VerificationChip {
	switch (stage.failureAction) {
		case "Kick":
			return {
				text: text.ts("guild_settings.verification_stages.chips.failure_kick"),
				tone: "error",
			};
		case "Timeout":
			return {
				text: text.ts("guild_settings.verification_stages.chips.failure_timeout", {
					duration: formatVerificationDuration(stage.failureTimeout ?? 0, text),
				}),
				tone: "warning",
			};
		case "None":
			return {
				text: text.ts("guild_settings.verification_stages.chips.failure_none"),
				tone: "neutral",
			};
	}
}

// Literal keys, one per value, so the i18n report sees each.
const AUDIENCE_KEYS = {
	Everyone: "guild_settings.verification_stages.chips.audience.Everyone",
	Flagged: "guild_settings.verification_stages.chips.audience.Flagged",
} as const satisfies Record<VerificationStage["audience"], string>;

const TRIGGER_KEYS = {
	Join: "guild_settings.verification_stages.chips.trigger.Join",
	NativeOnboarding: "guild_settings.verification_stages.chips.trigger.NativeOnboarding",
} as const satisfies Record<VerificationStage["trigger"], string>;

const CHALLENGE_KEYS = {
	Button: "guild_settings.verification_stages.chips.challenge.Button",
	Captcha: "guild_settings.verification_stages.chips.challenge.Captcha",
	Emoji: "guild_settings.verification_stages.chips.challenge.Emoji",
	Question: "guild_settings.verification_stages.chips.challenge.Question",
	Trust: "guild_settings.verification_stages.chips.challenge.Trust",
} as const satisfies Record<VerificationStage["challenge"], string>;

/** A stage in tags, in the order it happens: for whom, when, what, the role, and what a failure costs. */
export function verificationStageChips(
	stage: ChipStage,
	text: VerificationStageText,
	names: VerificationStageNames,
): VerificationChip[] {
	return [
		{
			text: text.ts(AUDIENCE_KEYS[stage.audience]),
			tone: stage.audience === "Flagged" ? "warning" : "neutral",
		},
		{ text: text.ts(TRIGGER_KEYS[stage.trigger]), tone: "neutral" },
		{ text: text.ts(CHALLENGE_KEYS[stage.challenge]), tone: "neutral" },
		...(stage.roleId === null
			? []
			: [
					{
						text: text.ts("guild_settings.verification_stages.chips.role", {
							role: roleName(stage.roleId, text, names),
						}),
						tone: "neutral" as const,
					},
				]),
		failureChip(stage, text),
	];
}

const PERMISSION_KEYS: Record<string, string> = {
	EmbedLinks: "guild_settings.verification_stages.permissions.EmbedLinks",
	KickMembers: "guild_settings.verification_stages.permissions.KickMembers",
	ManageRoles: "guild_settings.verification_stages.permissions.ManageRoles",
	ModerateMembers: "guild_settings.verification_stages.permissions.ModerateMembers",
	SendMessages: "guild_settings.verification_stages.permissions.SendMessages",
	ViewChannel: "guild_settings.verification_stages.permissions.ViewChannel",
};

/** A permission as Discord's settings name it; one this file does not know stays as it is. */
function permissionName(permission: string, text: VerificationStageText): string {
	const key = PERMISSION_KEYS[permission];
	return key ? text.ts(key) : permission;
}

type NamedStage = Pick<VerificationStage, "id" | "name">;

/** "Stage 2 “Server rules”" for each ID, in the order of the sequence; a stage that is gone is left out. */
function stageLabels(
	ids: readonly string[],
	stages: readonly NamedStage[],
	text: VerificationStageText,
): string[] {
	return stages.flatMap((stage, index) =>
		ids.includes(stage.id)
			? [
					text.ts("guild_settings.verification_stages.blockers.stage", {
						name: stage.name,
						number: index + 1,
					}),
				]
			: [],
	);
}

/** What is blocked, and what the administrator does about it. */
export interface VerificationBlockerLine {
	title: string;
	fix: string;
}

function stagesLine(
	key: "captcha" | "community" | "native" | "oldMessage",
	ids: readonly string[],
	stages: readonly NamedStage[],
	text: VerificationStageText,
): VerificationBlockerLine {
	const labels = stageLabels(ids, stages, text);
	const params = { count: labels.length, stages: text.list(labels) };
	switch (key) {
		case "captcha":
			return {
				fix: text.ts("guild_settings.verification_stages.blockers.captcha_fix"),
				title: text.tc("guild_settings.verification_stages.blockers.captcha_title", params),
			};
		case "community":
			return {
				fix: text.ts("guild_settings.verification_stages.blockers.community_fix"),
				title: text.tc(
					"guild_settings.verification_stages.blockers.community_title",
					params,
				),
			};
		case "native":
			return {
				fix: text.ts("guild_settings.verification_stages.blockers.native_fix"),
				title: text.tc("guild_settings.verification_stages.blockers.native_title", params),
			};
		case "oldMessage":
			return {
				fix: text.ts("guild_settings.verification_stages.blockers.old_message_fix"),
				title: text.tc(
					"guild_settings.verification_stages.blockers.old_message_title",
					params,
				),
			};
	}
}

/** A blocker in two sentences: what it stops, then how to fix it. */
export function verificationBlockerLine(
	blocker: VerificationBlocker,
	stages: readonly NamedStage[],
	text: VerificationStageText,
	names: VerificationStageNames,
): VerificationBlockerLine {
	switch (blocker.code) {
		case "noVerificationMessage":
			return {
				fix: text.ts("guild_settings.verification_stages.blockers.message_fix"),
				title: text.ts("guild_settings.verification_stages.blockers.message_title"),
			};
		case "oldVerificationMessage":
			return stagesLine("oldMessage", blocker.stageIds, stages, text);
		case "noFlaggedStage":
			return {
				fix: text.ts("guild_settings.verification_stages.blockers.no_flagged_stage_fix"),
				title: text.ts(
					"guild_settings.verification_stages.blockers.no_flagged_stage_title",
				),
			};
		case "sameRoles":
			return {
				fix: text.ts("guild_settings.verification_stages.blockers.same_roles_fix"),
				title: text.ts("guild_settings.verification_stages.blockers.same_roles_title"),
			};
		case "flaggedRole":
			return {
				fix: text.ts("guild_settings.verification_stages.blockers.flagged_role_fix"),
				title:
					blocker.role === "pending"
						? text.ts("guild_settings.verification_stages.blockers.pending_role_title")
						: text.ts(
								"guild_settings.verification_stages.blockers.verified_role_title",
							),
			};
		case "communityOff":
			return stagesLine("community", blocker.stageIds, stages, text);
		case "nativeOnboardingOff":
			return stagesLine("native", blocker.stageIds, stages, text);
		case "captchaUnavailable":
			return stagesLine("captcha", blocker.stageIds, stages, text);
		case "missingPermission": {
			const labels = stageLabels(blocker.stageIds, stages, text);
			const permission = permissionName(blocker.permission, text);
			return {
				fix: text.ts("guild_settings.verification_stages.blockers.permission_fix", {
					permission,
				}),
				title: text.tc("guild_settings.verification_stages.blockers.permission_title", {
					count: labels.length,
					permission,
					stages: text.list(labels),
				}),
			};
		}
		case "roleMissing":
			return {
				fix: text.ts("guild_settings.verification_stages.blockers.role_missing_fix"),
				title: text.ts("guild_settings.verification_stages.blockers.role_missing_title", {
					stage: text.list(stageLabels([blocker.stageId], stages, text)),
				}),
			};
		case "roleUnmanageable": {
			const role = roleName(blocker.roleId, text, names);
			return {
				fix: text.ts("guild_settings.verification_stages.blockers.role_unmanageable_fix", {
					role,
				}),
				title: text.ts(
					"guild_settings.verification_stages.blockers.role_unmanageable_title",
					{
						role,
						stage: text.list(stageLabels([blocker.stageId], stages, text)),
					},
				),
			};
		}
		case "logChannelMissing":
			return {
				fix: text.ts("guild_settings.verification_stages.blockers.log_missing_fix"),
				title: text.ts("guild_settings.verification_stages.blockers.log_missing_title"),
			};
		case "logPermissions":
			return {
				fix: text.ts("guild_settings.verification_stages.blockers.log_permissions_fix"),
				title: text.ts(
					"guild_settings.verification_stages.blockers.log_permissions_title",
					{
						channel: channelName(blocker.channelId, text, names),
						permissions: text.list(
							blocker.missing.map((permission) => permissionName(permission, text)),
						),
					},
				),
			};
	}
}

/** The line under the section's name in its banner. */
export function verificationVerdictHint(
	verdict: VerificationVerdict,
	text: VerificationStageText,
): string {
	switch (verdict.kind) {
		case "off":
			return text.ts("guild_settings.verification_stages.verdict.off");
		case "empty":
			return text.ts("guild_settings.verification_stages.verdict.empty");
		case "blocked":
			return text.tc("guild_settings.verification_stages.verdict.blocked", verdict.stages);
		case "attention":
			return text.ts("guild_settings.verification_stages.verdict.attention");
		case "ready":
			return text.ts("guild_settings.verification_stages.verdict.ready");
	}
}

/** The channel of the bot's verification message, as "#name". */
export function verificationChannelName(
	id: string,
	text: VerificationStageText,
	names: VerificationStageNames,
): string {
	return channelName(id, text, names);
}

// -----------------------------------------------------------------------------
// The writes
// -----------------------------------------------------------------------------

/**
 * Why a write was refused. `conflict` is the one the page acts on: another
 * administrator, or the bot's panel, changed the verification since it was read.
 */
export type VerificationStageWriteError =
	| { code: "conflict" | "limit" | "nameTaken" | "unknown" | "invalid" | "generic" }
	| { code: "messageChannel" | "role" }
	| { code: "stage"; problem: VerificationStageProblem }
	| { code: "messagePermissions"; missing: string[] };

const PLAIN_ERROR_CODES = new Set([
	"conflict",
	"limit",
	"nameTaken",
	"unknown",
	"invalid",
	"messageChannel",
	"role",
] as const);

type PlainErrorCode = typeof PLAIN_ERROR_CODES extends Set<infer Code> ? Code : never;

function isPlainErrorCode(code: unknown): code is PlainErrorCode {
	return typeof code === "string" && (PLAIN_ERROR_CODES as Set<string>).has(code);
}

function isStageProblem(problem: unknown): problem is VerificationStageProblem {
	return typeof problem === "string" && problem in VERIFICATION_STAGE_PROBLEM_KEYS;
}

/**
 * Reads why a route refused a write from the error `$fetch` threw: the route
 * puts `{ code, … }` in its error's `data`, which ofetch hands on as the
 * `data.data` of its `FetchError`. Anything else is `generic`: the network,
 * or a failure the page has no words for.
 */
export function readVerificationStageWriteError(error: unknown): VerificationStageWriteError {
	const data = (error as { data?: { data?: Record<string, unknown> } } | null)?.data?.data;
	const code = data?.code;

	if (isPlainErrorCode(code)) return { code };
	if (code === "stage" && isStageProblem(data?.problem)) {
		return { code: "stage", problem: data.problem };
	}
	if (code === "messagePermissions" && Array.isArray(data?.missing)) {
		return {
			code,
			missing: data.missing.filter((name): name is string => typeof name === "string"),
		};
	}
	return { code: "generic" };
}

/** A refused write in a sentence the administrator can act on. */
export function verificationStageWriteErrorMessage(
	error: VerificationStageWriteError,
	context: { messageChannelId?: string | null },
	text: VerificationStageText,
	names: VerificationStageNames,
): string {
	switch (error.code) {
		case "conflict":
			return text.ts("guild_settings.verification_stages.errors.conflict");
		case "limit":
			return text.ts("guild_settings.verification_stages.errors.limit");
		case "nameTaken":
			return text.ts("guild_settings.verification_stages.errors.nameTaken");
		case "unknown":
			return text.ts("guild_settings.verification_stages.errors.unknown");
		case "invalid":
			return text.ts("guild_settings.verification_stages.errors.invalid");
		case "generic":
			return text.ts("guild_settings.verification_stages.errors.generic");
		case "messageChannel":
			return text.ts("guild_settings.verification_stages.errors.messageChannel");
		case "role":
			return text.ts("guild_settings.verification_stages.errors.role");
		case "stage":
			return text.ts(VERIFICATION_STAGE_PROBLEM_KEYS[error.problem]);
		case "messagePermissions":
			return text.ts("guild_settings.verification_stages.errors.messagePermissions", {
				channel:
					context.messageChannelId == null
						? text.ts("guild_settings.verification_stages.unknown_channel")
						: channelName(context.messageChannelId, text, names),
				permissions: text.list(
					error.missing.map((permission) => permissionName(permission, text)),
				),
			});
	}
}

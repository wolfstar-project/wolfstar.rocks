/**
 * The stages of the verification of a guild: what a new member must pass
 * before they are in, each with a challenge, and what tells an administrator
 * which of them the bot cannot run yet.
 *
 * The bot (wolfstar-project/wolfstar) owns the tables and runs the stages in
 * Discord, but the `Trust` and the `Captcha` ones, which `/verify/<guild>`
 * serves. This file holds what the dashboard, its routes and the bot's panel
 * share: the limits, the reader of a stage, and the readiness check. Nothing
 * here touches the database or Discord.
 */
import type { Snowflake } from "discord-api-types/v10";

/** The most stages a guild has, one of them `Trust` at most. */
export const MaximumVerificationStages = 6;

/** The longest texts, in characters, and the most answers a question takes. */
export const VerificationStageLimits = {
	/** The name of a stage, 1 to 32. */
	stageName: 32,
	/** The text of a `Question` challenge, 1 to 200. */
	question: 200,
	/** One accepted answer, 1 to 100. */
	answer: 100,
	/** The accepted answers of a question, 1 to 5. */
	answers: 5,
} as const;

/** How many times a member may answer wrong before the stage fails. */
export const VerificationAttempts = { minimum: 1, maximum: 5 } as const;

/** How long a member has to pass a stage, in seconds; `0` sets no limit. */
export const VerificationTimeLimitSeconds = { minimum: 60, maximum: 604_800 } as const;

/** How long the `Timeout` failure action lasts, in seconds: Discord's own range, up to 28 days. */
export const VerificationFailureTimeoutSeconds = { minimum: 60, maximum: 2_419_200 } as const;

/** Who a stage is for, the `VerificationStageAudience` enum: everybody, or only who a rule flagged. */
export const VerificationStageAudiences = ["Everyone", "Flagged"] as const;
export type VerificationStageAudience = (typeof VerificationStageAudiences)[number];

/** When a stage starts, the `VerificationStageTrigger` enum. */
export const VerificationStageTriggers = ["Join", "NativeOnboarding"] as const;
export type VerificationStageTrigger = (typeof VerificationStageTriggers)[number];

/**
 * What a stage asks of the member, the `VerificationChallenge` enum. `Captcha`
 * and `Trust` are passed on the verification page, the others in Discord.
 */
export const VerificationChallenges = ["Button", "Emoji", "Question", "Captcha", "Trust"] as const;
export type VerificationChallenge = (typeof VerificationChallenges)[number];

/** What WolfStar does to a member who fails a stage, the `VerificationFailureAction` enum. */
export const VerificationFailureActions = ["None", "Kick", "Timeout"] as const;
export type VerificationFailureAction = (typeof VerificationFailureActions)[number];

/** A stage as an administrator edits it, with the names of its columns. */
export interface VerificationStageInput {
	name: string;
	enabled: boolean;
	audience: VerificationStageAudience;
	trigger: VerificationStageTrigger;
	challenge: VerificationChallenge;
	/** The text of a `Question`; `null` for the other challenges. */
	question: string | null;
	/** The accepted answers of a `Question`, compared whatever the case; empty for the others. */
	answers: string[];
	maxAttempts: number;
	/** In seconds; `0` sets no limit. */
	timeLimit: number;
	/** The role the member gets when they pass. */
	roleId: Snowflake | null;
	failureAction: VerificationFailureAction;
	/** In seconds, for `Timeout`; `null` for the other actions. */
	failureTimeout: number | null;
}

/** A stage as it is stored. */
export interface VerificationStage extends VerificationStageInput {
	id: string;
	/** Its place in the sequence, from 0. */
	position: number;
	/** In milliseconds. */
	createdAt: number;
}

/**
 * Why the editor or the routes refuse a stage, in the order the editor shows
 * them.
 */
export type VerificationStageProblem =
	| "name"
	| "captcha"
	| "trustTaken"
	| "question"
	| "answers"
	| "attempts"
	| "timeLimit"
	| "trustTimeout"
	| "failureTimeout";

export type VerificationStageParse =
	| { ok: true; value: VerificationStageInput }
	| { ok: false; problem: VerificationStageProblem };

function isWholeNumberIn(value: number, range: { minimum: number; maximum: number }): boolean {
	return Number.isInteger(value) && value >= range.minimum && value <= range.maximum;
}

/** The answers as they are stored: trimmed, without the blank ones and the repeats. */
function normalizeAnswers(answers: readonly string[]): string[] {
	const seen = new Set<string>();
	const kept: string[] = [];
	for (const answer of answers) {
		const trimmed = answer.trim();
		const key = trimmed.toLowerCase();
		if (trimmed.length === 0 || seen.has(key)) continue;
		seen.add(key);
		kept.push(trimmed);
	}
	return kept;
}

type QuestionParse =
	| { ok: true; question: string | null; answers: string[] }
	| { ok: false; problem: "question" | "answers" };

function parseQuestion(input: VerificationStageInput): QuestionParse {
	if (input.challenge !== "Question") return { answers: [], ok: true, question: null };

	const question = (input.question ?? "").trim();
	if (question.length === 0 || question.length > VerificationStageLimits.question) {
		return { ok: false, problem: "question" };
	}

	const answers = normalizeAnswers(input.answers);
	const fits =
		answers.length > 0 &&
		answers.length <= VerificationStageLimits.answers &&
		answers.every((answer) => answer.length <= VerificationStageLimits.answer);
	return fits ? { answers, ok: true, question } : { ok: false, problem: "answers" };
}

/**
 * Reads a stage into the one the bot can run, or the first reason it cannot:
 * the name and the answers are trimmed, and the fields a challenge or a
 * failure action does not use are emptied, so a stored stage never carries
 * the question of a challenge it no longer has.
 *
 * The captcha is given only while the site can check it (`captchaAvailable`,
 * the Turnstile keys are set). `keepsCaptcha` reads a stage that already has
 * it, so it can still be edited and switched off when the keys are gone. A
 * guild has one `Trust` stage (`trustTaken`, another stage is it), and that one
 * never times a member out: the bot refuses it too.
 */
export function parseVerificationStage(
	input: VerificationStageInput,
	options: { captchaAvailable?: boolean; keepsCaptcha?: boolean; trustTaken?: boolean } = {},
): VerificationStageParse {
	const name = input.name.trim();
	if (name.length === 0 || name.length > VerificationStageLimits.stageName) {
		return { ok: false, problem: "name" };
	}
	if (input.challenge === "Captcha" && !options.captchaAvailable && !options.keepsCaptcha) {
		return { ok: false, problem: "captcha" };
	}
	if (input.challenge === "Trust" && options.trustTaken) {
		return { ok: false, problem: "trustTaken" };
	}

	const question = parseQuestion(input);
	if (!question.ok) return question;

	if (!isWholeNumberIn(input.maxAttempts, VerificationAttempts)) {
		return { ok: false, problem: "attempts" };
	}
	if (input.timeLimit !== 0 && !isWholeNumberIn(input.timeLimit, VerificationTimeLimitSeconds)) {
		return { ok: false, problem: "timeLimit" };
	}

	const timesOut = input.failureAction === "Timeout";
	if (timesOut && input.challenge === "Trust") return { ok: false, problem: "trustTimeout" };
	if (
		timesOut &&
		(input.failureTimeout === null ||
			!isWholeNumberIn(input.failureTimeout, VerificationFailureTimeoutSeconds))
	) {
		return { ok: false, problem: "failureTimeout" };
	}

	return {
		ok: true,
		value: {
			...input,
			answers: question.answers,
			failureTimeout: timesOut ? input.failureTimeout : null,
			name,
			question: question.question,
		},
	};
}

// -----------------------------------------------------------------------------
// Readiness
// -----------------------------------------------------------------------------

/** The permissions of the bot a stage can need, by Discord's names. */
export type VerificationBotPermission = "ManageRoles" | "KickMembers" | "ModerateMembers";

/**
 * What the verification message of a guild is: not there, the one of before
 * the stages, which only links to the verification page, or the one with the
 * button every stage starts from.
 */
export type VerificationMessageState = "None" | "Link" | "Button";

/** One of the two roles the flagged members move between. */
export type VerificationFlaggedRole = "pending" | "verified";

/**
 * What keeps a stage, the flagged members or the log from working, with what
 * an administrator needs to fix it. Only the blockers that name stages, and a
 * message that is not there, block a stage.
 */
export type VerificationBlocker =
	| { code: "noVerificationMessage" }
	| { code: "oldVerificationMessage"; stageIds: string[] }
	| { code: "communityOff"; stageIds: string[] }
	| { code: "nativeOnboardingOff"; stageIds: string[] }
	| { code: "captchaUnavailable"; stageIds: string[] }
	| { code: "missingPermission"; permission: VerificationBotPermission; stageIds: string[] }
	| { code: "roleMissing"; stageId: string }
	| { code: "roleUnmanageable"; stageId: string; roleId: Snowflake }
	| { code: "noFlaggedStage" }
	| { code: "sameRoles" }
	| { code: "flaggedRole"; role: VerificationFlaggedRole }
	| { code: "logChannelMissing" }
	| { code: "logPermissions"; channelId: Snowflake; missing: string[] };

type ReadinessStage = Pick<
	VerificationStage,
	"id" | "enabled" | "audience" | "trigger" | "challenge" | "roleId" | "failureAction"
>;

export interface VerificationReadinessInput {
	stages: readonly ReadinessStage[];
	/** Whether the site checks a captcha: its Turnstile keys are set. */
	captchaAvailable: boolean;
	message: VerificationMessageState;
	/** Whether a rule that is on flags members, so the pending and verified roles matter. */
	flags: boolean;
	pendingRoleId: Snowflake | null;
	verifiedRoleId: Snowflake | null;
	/** Whether the guild has Discord's Community. */
	community: boolean;
	/** Whether Discord's own onboarding is on in the guild. */
	nativeOnboarding: boolean;
	bot: {
		manageRoles: boolean;
		kickMembers: boolean;
		moderateMembers: boolean;
		/** The position of the bot's highest role: it gives only the roles below it. */
		highestRolePosition: number;
	};
	roles: readonly { id: Snowflake; position: number; managed: boolean }[];
	/**
	 * The log channel: `null` when none is set, not `found` when it is gone,
	 * otherwise the permissions the bot lacks in it.
	 */
	logChannel:
		| null
		| { found: false }
		| { found: true; channelId: Snowflake; missing: readonly string[] };
}

function idsOf(stages: readonly ReadinessStage[]): string[] {
	return stages.map((stage) => stage.id);
}

function messageBlockers(
	stages: readonly ReadinessStage[],
	message: VerificationMessageState,
): VerificationBlocker[] {
	if (stages.length === 0 || message === "Button") return [];
	if (message === "None") return [{ code: "noVerificationMessage" }];
	// The page serves `Trust` and `Captcha`, so a link to it is enough for them.
	const inDiscord = stages.filter(
		(stage) => stage.challenge !== "Trust" && stage.challenge !== "Captcha",
	);
	return inDiscord.length > 0
		? [{ code: "oldVerificationMessage", stageIds: idsOf(inDiscord) }]
		: [];
}

function discordBlockers(
	stages: readonly ReadinessStage[],
	input: VerificationReadinessInput,
): VerificationBlocker[] {
	const waiting = idsOf(stages.filter((stage) => stage.trigger === "NativeOnboarding"));
	if (waiting.length === 0) return [];
	// One step at a time: Discord's onboarding cannot be on before Community is.
	if (!input.community) return [{ code: "communityOff", stageIds: waiting }];
	return input.nativeOnboarding ? [] : [{ code: "nativeOnboardingOff", stageIds: waiting }];
}

function permissionBlockers(
	stages: readonly ReadinessStage[],
	bot: VerificationReadinessInput["bot"],
): VerificationBlocker[] {
	const needs: [VerificationBotPermission, boolean, readonly ReadinessStage[]][] = [
		["ManageRoles", bot.manageRoles, stages.filter((stage) => stage.roleId !== null)],
		["KickMembers", bot.kickMembers, stages.filter((stage) => stage.failureAction === "Kick")],
		[
			"ModerateMembers",
			bot.moderateMembers,
			stages.filter((stage) => stage.failureAction === "Timeout"),
		],
	];
	return needs
		.filter(([, held, needing]) => !held && needing.length > 0)
		.map(([permission, , needing]) => ({
			code: "missingPermission",
			permission,
			stageIds: idsOf(needing),
		}));
}

/** Why the bot cannot give a role, `null` when it can. Manage Roles is asked apart. */
function roleProblem(
	roleId: Snowflake,
	input: VerificationReadinessInput,
): "missing" | "unmanageable" | null {
	const role = input.roles.find((candidate) => candidate.id === roleId);
	if (!role) return "missing";
	return role.managed || role.position >= input.bot.highestRolePosition ? "unmanageable" : null;
}

function roleBlockers(
	stages: readonly ReadinessStage[],
	input: VerificationReadinessInput,
): VerificationBlocker[] {
	// Without Manage Roles the bot gives no role at all: that blocker says it.
	if (!input.bot.manageRoles) return [];

	const blockers: VerificationBlocker[] = [];
	for (const stage of stages) {
		if (stage.roleId === null) continue;
		const problem = roleProblem(stage.roleId, input);
		if (problem === "missing") {
			blockers.push({ code: "roleMissing", stageId: stage.id });
		} else if (problem === "unmanageable") {
			blockers.push({ code: "roleUnmanageable", roleId: stage.roleId, stageId: stage.id });
		}
	}
	return blockers;
}

/**
 * Whether the guild has a stage that holds the members a rule or the Anti-Raid
 * flags: one that is on, for the flagged members.
 */
export function hasFlaggedStage(
	stages: readonly Pick<VerificationStage, "enabled" | "audience">[],
): boolean {
	return stages.some((stage) => stage.enabled && stage.audience === "Flagged");
}

/** What keeps the bot from holding the members the rules flag, as the bot's panel tells it. */
function flaggedBlockers(input: VerificationReadinessInput): VerificationBlocker[] {
	if (!input.flags) return [];

	const { pendingRoleId, verifiedRoleId } = input;
	const cannotGive = (roleId: Snowflake | null) =>
		roleId !== null && (!input.bot.manageRoles || roleProblem(roleId, input) !== null);

	const blockers: VerificationBlocker[] = [];
	if (!hasFlaggedStage(input.stages)) blockers.push({ code: "noFlaggedStage" });
	if (pendingRoleId !== null && pendingRoleId === verifiedRoleId) {
		blockers.push({ code: "sameRoles" });
	}
	if (cannotGive(pendingRoleId)) blockers.push({ code: "flaggedRole", role: "pending" });
	if (cannotGive(verifiedRoleId)) blockers.push({ code: "flaggedRole", role: "verified" });
	return blockers;
}

function logBlockers(logChannel: VerificationReadinessInput["logChannel"]): VerificationBlocker[] {
	if (logChannel === null) return [];
	if (!logChannel.found) return [{ code: "logChannelMissing" }];
	return logChannel.missing.length > 0
		? [
				{
					channelId: logChannel.channelId,
					code: "logPermissions",
					missing: [...logChannel.missing],
				},
			]
		: [];
}

/**
 * What the bot cannot do with the verification as it is set up: only the stages
 * that are on count, the flagged members count while a rule flags some, and
 * the log channel counts whatever the stages.
 */
export function verificationReadiness(input: VerificationReadinessInput): VerificationBlocker[] {
	const stages = input.stages.filter((stage) => stage.enabled);
	const captcha = input.captchaAvailable
		? []
		: idsOf(stages.filter((stage) => stage.challenge === "Captcha"));

	return [
		...messageBlockers(stages, input.message),
		...discordBlockers(stages, input),
		...(captcha.length > 0 ? [{ code: "captchaUnavailable", stageIds: captcha } as const] : []),
		...permissionBlockers(stages, input.bot),
		...roleBlockers(stages, input),
		...flaggedBlockers(input),
		...logBlockers(input.logChannel),
	];
}

function blockedBy(blocker: VerificationBlocker, enabled: readonly string[]): readonly string[] {
	switch (blocker.code) {
		case "noVerificationMessage":
			return enabled;
		case "oldVerificationMessage":
		case "communityOff":
		case "nativeOnboardingOff":
		case "captchaUnavailable":
		case "missingPermission":
			return blocker.stageIds;
		case "roleMissing":
		case "roleUnmanageable":
			return [blocker.stageId];
		case "noFlaggedStage":
		case "sameRoles":
		case "flaggedRole":
		case "logChannelMissing":
		case "logPermissions":
			return [];
	}
}

/** The stages the blockers keep from working. */
export function blockedVerificationStageIds(
	blockers: readonly VerificationBlocker[],
	stages: readonly Pick<VerificationStage, "id" | "enabled">[],
): Set<string> {
	const enabled = stages.filter((stage) => stage.enabled).map((stage) => stage.id);
	return new Set(blockers.flatMap((blocker) => blockedBy(blocker, enabled)));
}

/** Whether a blocker keeps the flagged members from being held, which no stage shows. */
function blocksFlagged(blocker: VerificationBlocker): boolean {
	return (
		blocker.code === "noFlaggedStage" ||
		blocker.code === "sameRoles" ||
		blocker.code === "flaggedRole"
	);
}

/**
 * The one line of the section's banner: off, the flagged members are not
 * held, no stage on, some stages blocked, or ready.
 */
export type VerificationVerdict =
	| { kind: "off" }
	| { kind: "empty" }
	| { kind: "blocked"; stages: number }
	| { kind: "attention" }
	| { kind: "ready" };

export function verificationVerdict(input: {
	enabled: boolean;
	stages: readonly Pick<VerificationStage, "id" | "enabled">[];
	blockers: readonly VerificationBlocker[];
}): VerificationVerdict {
	if (!input.enabled) return { kind: "off" };

	const blocked = blockedVerificationStageIds(input.blockers, input.stages).size;
	if (blocked > 0) return { kind: "blocked", stages: blocked };
	if (input.blockers.some(blocksFlagged)) return { kind: "attention" };
	return input.stages.some((stage) => stage.enabled) ? { kind: "ready" } : { kind: "empty" };
}

// -----------------------------------------------------------------------------
// What the routes answer
// -----------------------------------------------------------------------------

/** How many members passed, failed and wait at a stage. */
export interface VerificationStageCounts {
	passed: number;
	failed: number;
	waiting: number;
}

/**
 * `GET /api/guilds/:guild/verification`, and the answer of every write of a
 * stage or of the message, so the page replaces its copy. The switch, the
 * roles and the log channel are settings, which the save bar writes.
 */
export interface VerificationStagesState {
	/** Rises with every change; a write sends the one it read, and an old one is refused. */
	revision: number;
	/** Where the verification message is posted; `null` when none is. */
	messageChannelId: Snowflake | null;
	/** In `position` order. */
	stages: VerificationStage[];
	/** The last seven days, every stage together, the deleted ones too. */
	week: VerificationStageCounts;
	/** The last seven days of each stage, by its ID. */
	weekByStage: Record<string, VerificationStageCounts>;
	blockers: VerificationBlocker[];
	/** Whether the site checks a captcha, so the editor offers the `Captcha` challenge. */
	captchaAvailable: boolean;
}

import type { VerificationMemberRecord } from "#server/database/settings/verification/members";
import type { VerificationStage } from "#shared/utils/verification-stages";

/**
 * Where a member is in the verification, worked out as the bot does in
 * `projects/bot/src/lib/verification/flow.ts`: the page shows only the stage
 * the bot would let them pass, since it checks the request the same way.
 */

/**
 * How far before the member's join a row may have been written and still be
 * of this stay: the clock of the bot and the one of Discord are not the same.
 */
const VerificationStayTolerance = 2000;

/**
 * Whether the row of a member is of their current stay in the guild. The one
 * of an earlier stay, before they left and joined again, says nothing about
 * what they passed now.
 *
 * @param joinedAt When the member joined, `null` when Discord did not say: the
 * row is taken as it is then.
 */
export function isOfCurrentStay(
	row: Pick<VerificationMemberRecord, "createdAt">,
	joinedAt: number | null,
): boolean {
	return joinedAt === null || row.createdAt >= joinedAt - VerificationStayTolerance;
}

/**
 * The stage a member has to pass now, `null` when none is left: the one they
 * are on as long as it still is theirs to pass, else the first one they did
 * not pass, so a stage that is deleted or turned off under them leads to the
 * next one.
 */
export function getCurrentStage(
	stages: ReadonlyArray<VerificationStage>,
	row: Pick<VerificationMemberRecord, "flagged" | "passedStages" | "stageId">,
): VerificationStage | null {
	const left = stages
		.filter((stage) => stage.enabled && (row.flagged || stage.audience === "Everyone"))
		.filter((stage) => !row.passedStages.includes(stage.id))
		.toSorted((a, b) => a.position - b.position || (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
	return left.find((stage) => stage.id === row.stageId) ?? left[0] ?? null;
}

/** Whether a stage can start: one that waits for Discord's onboarding starts once it is completed. */
export function canStartStage(
	stage: Pick<VerificationStage, "trigger">,
	completedNativeOnboarding: boolean,
): boolean {
	return stage.trigger === "Join" || completedNativeOnboarding;
}

/**
 * When the time limit of a member's stage runs out, in milliseconds, or `null`
 * when it has none, or did not start yet.
 */
export function getStageDeadline(
	stage: Pick<VerificationStage, "timeLimit">,
	row: Pick<VerificationMemberRecord, "stageStartedAt">,
): number | null {
	return stage.timeLimit === 0 || row.stageStartedAt === null
		? null
		: row.stageStartedAt + stage.timeLimit * 1000;
}

/** Whether a member who waits on a stage has no attempt or no time left to pass it. */
export function hasFailedStage(
	stage: Pick<VerificationStage, "maxAttempts" | "timeLimit">,
	row: Pick<VerificationMemberRecord, "attempts" | "stageStartedAt">,
	now: number,
): boolean {
	const deadline = getStageDeadline(stage, row);
	return row.attempts >= stage.maxAttempts || (deadline !== null && now >= deadline);
}

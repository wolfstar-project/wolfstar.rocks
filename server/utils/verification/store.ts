import type {
	VerificationStageCounts,
	VerificationStage,
	VerificationStageInput,
} from "#shared/utils/verification-stages";
import type { Snowflake } from "discord-api-types/v10";

/** The stages and the message of a guild as the database holds them, with what their readiness reads. */
export interface VerificationStagesRecord {
	/** Rises with every change of the verification message or a stage. */
	revision: number;
	/** Whether a rule that is on flags members. */
	flags: boolean;
	pendingRoleId: Snowflake | null;
	verifiedRoleId: Snowflake | null;
	logChannelId: Snowflake | null;
	/** The channel of the verification message; `null` when none is posted. */
	messageChannelId: Snowflake | null;
	/** The verification message itself; `null` exactly when `messageChannelId` is. */
	messageId: Snowflake | null;
	/** In `position` order. */
	stages: VerificationStage[];
}

/** The last seven days of the stages of a guild. */
export interface VerificationWeek {
	week: VerificationStageCounts;
	weekByStage: Record<string, VerificationStageCounts>;
}

/** The writes of one change, inside its transaction. */
export interface VerificationStageStoreWrites {
	insertStage(stage: VerificationStageInput, position: number): Promise<VerificationStage>;
	updateStage(stageId: string, stage: Partial<VerificationStageInput>): Promise<void>;
	deleteStage(stageId: string): Promise<void>;
	/** Gives each stage its place: every ID, first to last. */
	setOrder(order: readonly string[]): Promise<void>;
	/** Remembers where the verification message was posted. */
	setMessage(channelId: Snowflake, messageId: Snowflake): Promise<void>;
}

export type VerificationChange<Value, Refusal> =
	| { ok: true; value: Value }
	| { ok: false; error: Refusal };

/**
 * Where the verification of a guild is kept. The routes take the one that
 * reaches the database; the tests take one that keeps it in memory.
 */
export interface VerificationStageStore {
	read(guildId: Snowflake): Promise<VerificationStagesRecord>;
	countWeek(guildId: Snowflake, now: number): Promise<VerificationWeek>;
	/**
	 * Runs a change in one transaction, after it took the revision: the change
	 * runs only when the guild's verification is still at `revision`, and is
	 * otherwise answered with `conflict`, nothing written. `change` gets the
	 * record as it is inside the transaction; what it refuses is rolled back.
	 */
	change<Value, Refusal>(
		guildId: Snowflake,
		revision: number,
		change: (
			writes: VerificationStageStoreWrites,
			current: VerificationStagesRecord,
		) => Promise<VerificationChange<Value, Refusal>>,
	): Promise<VerificationChange<Value, Refusal | { code: "conflict" }>>;
}

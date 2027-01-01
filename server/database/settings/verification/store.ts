import type {
	VerificationChange,
	VerificationStagesRecord,
	VerificationStageStore,
	VerificationStageStoreWrites,
	VerificationWeek,
} from "#server/utils/verification/store";
import type {
	VerificationStageCounts,
	VerificationStage,
	VerificationStageInput,
} from "#shared/utils/verification-stages";
import type { Snowflake } from "discord-api-types/v10";
import { db, type Database, type Models } from "#server/database/prisma";
import { withoutNulls } from "#server/database/settings/lists";
import { notifyGuildSettingsUpdate } from "#server/database/settings/notify";
import { asTimestampString, timestampStringToDate } from "#server/utils/timestamp-string";

type Orm = Database["orm"];
type StageRow = Omit<Models.public_GuildVerificationStage, "guild">;

/** How far back the counts read: the last 7 days. */
const VerificationCountWindow = 7 * 24 * 60 * 60 * 1000;

/**
 * What the bot is told changed when a rule, a stage or the message does: they
 * are no keys of `GuildData`, so they have a name of their own.
 */
export const VERIFICATION_NOTIFY_KEY = "verification";

function toSnowflake(value: bigint | null): Snowflake | null {
	return value === null ? null : String(value);
}

function toBigInt(value: Snowflake | null): bigint | null {
	return value === null ? null : BigInt(value);
}

/** A moment, as a `timestamp(3)` column compares with it: UTC without a zone. */
function toTimestamp(milliseconds: number) {
	return asTimestampString(new Date(milliseconds).toISOString().slice(0, -1));
}

/** A stage as the dashboard reads it, from its row. */
function toStage(row: StageRow): VerificationStage {
	return {
		answers: withoutNulls(row.answers),
		audience: row.audience,
		challenge: row.challenge,
		createdAt: timestampStringToDate(row.createdAt).getTime(),
		enabled: row.enabled,
		failureAction: row.failureAction,
		failureTimeout: row.failureTimeout,
		id: String(row.id),
		maxAttempts: row.maxAttempts,
		name: row.name,
		position: row.position,
		question: row.question,
		roleId: toSnowflake(row.roleId),
		timeLimit: row.timeLimit,
		trigger: row.trigger,
	};
}

/** The columns of the fields of a stage that are given, the role as a `bigint`. */
function toColumns(stage: Partial<VerificationStageInput>) {
	const { roleId, ...rest } = stage;
	return { ...rest, ...(roleId === undefined ? {} : { roleId: toBigInt(roleId) }) };
}

/**
 * Reads the verification of a guild; one that has no row yet is at revision 0,
 * with no stage.
 *
 * The revision is read first and the stages after it, one query after the
 * other: a write that commits in between raises the revision, so what this
 * answers is never older than its revision, and a write sent with it is
 * refused rather than overwriting what it did not see. The two queries in
 * parallel could pair stale stages with the newer revision.
 */
async function readRecord(orm: Orm, guildId: Snowflake): Promise<VerificationStagesRecord> {
	const id = BigInt(guildId);
	const row = await orm.public.GuildVerification.first({ id });
	const stages = await orm.public.GuildVerificationStage.where({ guildId: id }).all();
	const flaggingRule = await orm.public.GuildVerificationRule.first({
		enabled: true,
		guildId: id,
		verify: true,
	});
	return {
		flags: flaggingRule !== null,
		logChannelId: toSnowflake(row?.logChannelId ?? null),
		// The channel counts only with the message the bot posted in it.
		messageChannelId: row && row.messageId !== null ? toSnowflake(row.channelId) : null,
		messageId: toSnowflake(row?.messageId ?? null),
		pendingRoleId: toSnowflake(row?.pendingRoleId ?? null),
		verifiedRoleId: toSnowflake(row?.verifiedRoleId ?? null),
		revision: row?.revision ?? 0,
		stages: stages
			.map((stage) => toStage(stage))
			.toSorted((a, b) => a.position - b.position || (BigInt(a.id) < BigInt(b.id) ? -1 : 1)),
	};
}

function writesOf(orm: Orm, guildId: Snowflake): VerificationStageStoreWrites {
	const id = BigInt(guildId);
	const stageOf = (stageId: string) =>
		orm.public.GuildVerificationStage.where({ guildId: id, id: BigInt(stageId) });

	return {
		deleteStage: async (stageId) => {
			await stageOf(stageId).deleteAndCount();
		},
		insertStage: async (stage, position) => {
			const row = await orm.public.GuildVerificationStage.create({
				...toColumns(stage),
				answers: stage.answers,
				audience: stage.audience,
				challenge: stage.challenge,
				guildId: id,
				name: stage.name,
				position,
				trigger: stage.trigger,
			});
			return toStage(row);
		},
		setMessage: async (channelId, messageId) => {
			await orm.public.GuildVerification.where({ id }).updateAndCount({
				channelId: toBigInt(channelId),
				messageId: toBigInt(messageId),
			});
		},
		setOrder: async (order) => {
			for (const [position, stageId] of order.entries()) {
				await stageOf(stageId).updateAndCount({ position });
			}
		},
		updateStage: async (stageId, stage) => {
			await stageOf(stageId).updateAndCount(toColumns(stage));
		},
	};
}

/**
 * Takes the revision: raises it by one if the verification is still at
 * `revision`, and says whether it was. The rows above the verification's own are
 * made first, as every table references the chain above it. Two writes at the
 * same revision meet on the row: the second waits for the first, then finds
 * the revision moved on.
 */
async function takeRevision(orm: Orm, guildId: Snowflake, revision: number): Promise<boolean> {
	const id = BigInt(guildId);
	await orm.public.Guild.upsert({ create: { id, language: "en-US" }, update: { id } });
	await orm.public.Modules.upsert({ create: { id }, update: { id } });
	await orm.public.GuildVerification.upsert({ create: { id }, update: { id } });

	const taken = await orm.public.GuildVerification.where({ id, revision }).updateAndCount({
		revision: revision + 1,
	});
	return Number(taken) > 0;
}

/** Whether `error`, or what caused it, is `signal`: the transaction may wrap what its callback throws. */
function isCausedBy(error: unknown, signal: Error): boolean {
	for (let current = error; current instanceof Error; current = current.cause) {
		if (current === signal) return true;
	}
	return false;
}

async function change<Value, Refusal>(
	guildId: Snowflake,
	revision: number,
	run: (
		writes: VerificationStageStoreWrites,
		current: VerificationStagesRecord,
	) => Promise<VerificationChange<Value, Refusal>>,
): Promise<VerificationChange<Value, Refusal | { code: "conflict" }>> {
	// A refusal leaves nothing behind: the transaction is rolled back by
	// throwing this out of it, and the refusal is answered as a value.
	const rollback = new Error("The verification change was refused");
	let refusal: VerificationChange<Value, Refusal | { code: "conflict" }> | null = null;

	try {
		return await db.transaction(async (tx) => {
			if (!(await takeRevision(tx.orm, guildId, revision))) {
				refusal = { error: { code: "conflict" }, ok: false };
				throw rollback;
			}

			const result = await run(writesOf(tx.orm, guildId), await readRecord(tx.orm, guildId));
			if (!result.ok) {
				refusal = result;
				throw rollback;
			}

			// The bot caches the verification per process: told inside the
			// transaction, it reads the change only once it is committed.
			await notifyGuildSettingsUpdate(tx, guildId, [VERIFICATION_NOTIFY_KEY]);
			return result;
		});
	} catch (error) {
		if (refusal !== null && isCausedBy(error, rollback)) return refusal;
		throw error;
	}
}

const NO_COUNTS: VerificationStageCounts = { failed: 0, passed: 0, waiting: 0 };

/**
 * Counts the members who passed each stage: the ones who wait now, and the
 * ones whose verification ended since. A row holds the stages its member
 * passed and not when, so a member who waits for long counts as long as they do.
 * A member who tries again has a new row that keeps the stages of the one that
 * failed, so members are counted and not rows.
 */
async function countPassedStages(guildId: Snowflake, since: string) {
	const plan = db.raw.sql`
		SELECT passed."stage" AS "stageId", count(DISTINCT member."user_id") AS "total"
		FROM "public"."VerificationMember" AS member
		CROSS JOIN LATERAL unnest(member."passed_stages") AS passed("stage")
		WHERE member."guild_id" = ${BigInt(guildId)}::bigint
			AND (member."status" = 'Waiting' OR member."resolved_at" >= ${since}::timestamp)
			AND passed."stage" IS NOT NULL
		GROUP BY passed."stage"`
		.returnsRow({ stageId: "pg/int8@1", total: "pg/int8@1" })
		.build();
	return db.runtime().query(plan);
}

/**
 * Counts what came of the members in the last 7 days, by when it happened, and
 * who waits now, however long ago they joined: who passed every stage, and who
 * failed one (its time limit or its attempts), whatever the failure did. Each
 * stage has who passed it, who failed at it and who waits at it; the rows of a
 * deleted stage count in the week, and in no stage.
 */
async function countWeek(guildId: Snowflake, now: number): Promise<VerificationWeek> {
	const id = BigInt(guildId);
	const since = toTimestamp(now - VerificationCountWindow);
	const members = db.orm.public.VerificationMember;

	const [resolved, waiting, passedStages] = await Promise.all([
		members
			.where({ guildId: id })
			.where((row) => row.resolvedAt.gte(since))
			.groupBy("stageId", "status", "resolution")
			.aggregate((aggregate) => ({ total: aggregate.count() })),
		members
			.where({ guildId: id, status: "Waiting" })
			.groupBy("stageId")
			.aggregate((aggregate) => ({ total: aggregate.count() })),
		countPassedStages(guildId, since),
	]);

	const week: VerificationWeek = { week: { ...NO_COUNTS }, weekByStage: {} };
	const addToStage = (
		stageId: bigint | null,
		status: keyof VerificationStageCounts,
		total: number,
	) => {
		if (stageId === null) return;
		const counts = (week.weekByStage[String(stageId)] ??= { ...NO_COUNTS });
		counts[status] += total;
	};

	for (const { resolution, stageId, status, total } of resolved) {
		if (status === "Verified") week.week.passed += Number(total);
		if (resolution === "TimeLimit" || resolution === "Attempts") {
			week.week.failed += Number(total);
			addToStage(stageId, "failed", Number(total));
		}
	}
	for (const { stageId, total } of waiting) {
		week.week.waiting += Number(total);
		addToStage(stageId, "waiting", Number(total));
	}
	for (const { stageId, total } of passedStages) addToStage(stageId, "passed", Number(total));
	return week;
}

/**
 * The verification of a guild in the database the bot shares. The bot owns the
 * tables; the dashboard writes the stages and where the verification message
 * is, and never where a member is.
 */
export const verificationStageStore: VerificationStageStore = {
	change,
	countWeek,
	read: (guildId) => readRecord(db.orm, guildId),
};

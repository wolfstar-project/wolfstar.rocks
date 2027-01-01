import type { Database, Models } from "#server/database/prisma";
import type {
	VerificationStatus,
	VerificationQueueFilter,
	VerificationResolution,
} from "#shared/utils/verification";
import type { Snowflake } from "discord-api-types/v10";
import { isRowId } from "#server/database/settings/ids";
import { withoutNulls } from "#server/database/settings/lists";
import { asTimestampString, timestampStringToDate } from "#server/utils/timestamp-string";

type Orm = Database["orm"];
type MemberRow = Omit<Models.public_VerificationMember, "guild" | "rule" | "stage">;

/** A row of the queue as the database has it, the IDs as text and the times in milliseconds. */
export interface VerificationMemberRecord {
	id: string;
	guildId: Snowflake;
	userId: Snowflake;
	status: VerificationStatus;
	resolution: VerificationResolution | null;
	/** The stage they are on, or the last one they were on: `null` once it is deleted. */
	stageId: string | null;
	stageName: string | null;
	/** The wrong answers they gave to the stage. */
	attempts: number;
	/** `null` while the stage did not start, which waits for Discord's onboarding or the button. */
	stageStartedAt: number | null;
	/** The stages they passed in this stay. */
	passedStages: string[];
	flagged: boolean;
	ruleId: string | null;
	ruleName: string | null;
	moderatorId: Snowflake | null;
	caseId: number | null;
	accountCreatedAt: number | null;
	defaultAvatar: boolean;
	generatedName: boolean;
	trust: number | null;
	linkedAccounts: number;
	createdAt: number;
	expiresAt: number | null;
	resolvedAt: number | null;
}

/** How far back the queue and its counts read: the last 7 days. */
export const VerificationQueueWindow = 7 * 24 * 60 * 60 * 1000;

/** How many rows a page of the queue has. */
const VerificationQueuePageSize = 25;

function toMilliseconds(value: string | null): number | null {
	return value === null ? null : timestampStringToDate(value).getTime();
}

/** A moment, as a `timestamp(3)` column compares with it: UTC without a zone. */
function toTimestamp(milliseconds: number) {
	return asTimestampString(new Date(milliseconds).toISOString().slice(0, -1));
}

export function toVerificationMember(row: MemberRow): VerificationMemberRecord {
	return {
		id: String(row.id),
		guildId: String(row.guildId),
		userId: String(row.userId),
		status: row.status,
		resolution: row.resolution,
		stageId: row.stageId === null ? null : String(row.stageId),
		stageName: row.stageName,
		attempts: row.attempts,
		stageStartedAt: toMilliseconds(row.stageStartedAt),
		passedStages: withoutNulls(row.passedStages).map(String),
		flagged: row.flagged,
		ruleId: row.ruleId === null ? null : String(row.ruleId),
		ruleName: row.ruleName,
		moderatorId: row.moderatorId === null ? null : String(row.moderatorId),
		caseId: row.caseId,
		accountCreatedAt: toMilliseconds(row.accountCreatedAt),
		defaultAvatar: row.defaultAvatar,
		generatedName: row.generatedName,
		trust: row.trust,
		linkedAccounts: row.linkedAccounts,
		createdAt: timestampStringToDate(row.createdAt).getTime(),
		expiresAt: toMilliseconds(row.expiresAt),
		resolvedAt: toMilliseconds(row.resolvedAt),
	};
}

interface VerificationMemberPage {
	rows: VerificationMemberRecord[];
	nextCursor: string | null;
}

/**
 * Reads a page of the members who wait, the flagged ones first, each newest
 * first. They are listed however long ago they joined: a stage with no time
 * limit ends for nobody, and the "waiting" count counts them all.
 *
 * The cursor says which of the two lists the last row of the page before was
 * of: `1-<id>` for a flagged member, `0-<id>` for the others.
 */
async function fetchWaitingPage(
	orm: Orm,
	guildId: Snowflake,
	cursor: string | undefined,
	limit: number,
): Promise<VerificationMemberPage> {
	const after = cursor === undefined ? null : { flagged: cursor[0] === "1", id: cursor.slice(2) };
	if (after !== null && !(/^[01]-/u.test(cursor ?? "") && isRowId(after.id))) {
		return { rows: [], nextCursor: null };
	}

	const rows: VerificationMemberRecord[] = [];
	for (const flagged of [true, false]) {
		if (rows.length > limit || (flagged && after?.flagged === false)) continue;

		let query = orm.public.VerificationMember.where({
			guildId: BigInt(guildId),
			status: "Waiting",
			flagged,
		});
		if (after?.flagged === flagged) query = query.where((row) => row.id.lt(BigInt(after.id)));
		const found = await query
			.orderBy((row) => row.id.desc())
			.limit(limit + 1 - rows.length)
			.all();
		rows.push(...found.map((row) => toVerificationMember(row)));
	}

	const page = rows.slice(0, limit);
	const last = page.at(-1);
	return {
		rows: page,
		nextCursor: rows.length > limit && last ? `${last.flagged ? 1 : 0}-${last.id}` : null,
	};
}

/**
 * Reads a page of the queue of a guild: the rows of the last 7 days, newest
 * first, of one status or of every one, after the one `cursor` names. The ones
 * that wait are read as {@linkcode fetchWaitingPage} says.
 *
 * @param orm The ORM surface to read through.
 * @param guildId The guild's ID.
 * @param options The status (`all` for every one), the cursor of the page
 * before, the moment the 7 days end, and how many rows to read.
 * @returns The rows, and the cursor of the next page: `null` on the last one.
 */
export async function fetchVerificationMemberPage(
	orm: Orm,
	guildId: Snowflake,
	options: {
		status: VerificationQueueFilter;
		cursor?: string | undefined;
		now: number;
		limit?: number;
	},
): Promise<VerificationMemberPage> {
	const { status, cursor, now, limit = VerificationQueuePageSize } = options;
	if (status === "Waiting") return fetchWaitingPage(orm, guildId, cursor, limit);
	if (cursor !== undefined && !isRowId(cursor)) return { rows: [], nextCursor: null };

	const since = toTimestamp(now - VerificationQueueWindow);
	let query = orm.public.VerificationMember.where({
		guildId: BigInt(guildId),
		...(status === "all" ? {} : { status }),
	}).where((row) => row.createdAt.gte(since));
	if (cursor !== undefined) query = query.where((row) => row.id.lt(BigInt(cursor)));
	const rows = await query
		.orderBy((row) => row.id.desc())
		// One more than the page, to know whether another page follows:
		.limit(limit + 1)
		.all();

	const page = rows.slice(0, limit).map((row) => toVerificationMember(row));
	const last = page.at(-1);
	return { rows: page, nextCursor: rows.length > limit && last ? last.id : null };
}

/**
 * Counts the rows of the queue of a guild of the last 7 days by filter, and
 * the members who wait now, however long ago they joined.
 */
export async function countVerificationMembers(
	orm: Orm,
	guildId: Snowflake,
	now: number,
): Promise<{ counts: Record<VerificationQueueFilter, number>; waiting: number }> {
	const id = BigInt(guildId);
	const since = toTimestamp(now - VerificationQueueWindow);
	const members = orm.public.VerificationMember;
	const [waitingRow, groups] = await Promise.all([
		members
			.where({ guildId: id, status: "Waiting" })
			.aggregate((aggregate) => ({ total: aggregate.count() })),
		members
			.where({ guildId: id })
			.where((row) => row.createdAt.gte(since))
			.groupBy("status")
			.aggregate((aggregate) => ({ total: aggregate.count() })),
	]);

	const totals = new Map(groups.map((group) => [group.status, Number(group.total)]));
	const totalOf = (status: VerificationStatus) => totals.get(status) ?? 0;
	const waiting = Number(waitingRow.total);
	return {
		counts: {
			// The Waiting filter lists everyone who waits, so it counts them all.
			Waiting: waiting,
			Verified: totalOf("Verified"),
			Failed: totalOf("Failed"),
			Kicked: totalOf("Kicked"),
			Banned: totalOf("Banned"),
			all: [...totals.values()].reduce((sum, total) => sum + total, 0),
		},
		waiting,
	};
}

/**
 * Reads a row of the queue of a guild by its ID.
 * @returns The row, `null` when the guild has none with that ID, or the ID is not one.
 */
export async function fetchVerificationMemberRow(
	orm: Orm,
	guildId: Snowflake,
	memberRowId: string,
): Promise<VerificationMemberRecord | null> {
	if (!isRowId(memberRowId)) return null;

	const row = await orm.public.VerificationMember.first({
		id: BigInt(memberRowId),
		guildId: BigInt(guildId),
	});
	return row === null ? null : toVerificationMember(row);
}

/**
 * Reads the latest row of a member in the verification of a guild: the one
 * that waits when one does (a member waits once at most), else the last resolved.
 * @returns The row, `null` when the member never had one.
 */
export async function fetchLatestVerificationMember(
	orm: Orm,
	guildId: Snowflake,
	userId: Snowflake,
): Promise<VerificationMemberRecord | null> {
	const [row] = await orm.public.VerificationMember.where({
		guildId: BigInt(guildId),
		userId: BigInt(userId),
	})
		.orderBy((row) => row.id.desc())
		.limit(1)
		.all();
	return row === undefined ? null : toVerificationMember(row);
}

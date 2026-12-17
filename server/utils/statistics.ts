import type { Database } from "#server/database/prisma";
import type { ModerationActionName } from "#shared/types/moderation-types";
import type { GuildStatistics, StatisticsWindow } from "#shared/utils/statistics";
import { MODERATION_ACTIONS } from "#shared/types/moderation-types";
import {
	countCasesByType,
	dayKeyInTimeZone,
	fillDaily,
	startOfDayInTimeZone,
	STATISTICS_TOP_COMMANDS,
	statisticsDayKeys,
} from "#shared/utils/statistics";

export interface StatisticsRequest {
	guildId: string;
	days: StatisticsWindow;
	timeZone: string;
	now: Date;
}

const ACTIONS: ReadonlySet<string> = new Set(MODERATION_ACTIONS);

function isModerationActionName(value: string): value is ModerationActionName {
	return ACTIONS.has(value);
}

/**
 * The rows the bot wrote for a guild in the window, counted in PostgreSQL.
 *
 * The tables keep UTC in `timestamp without time zone` columns. The window
 * runs from the first instant of its first day in `timeZone` to the first
 * instant of the day after its last, and each row is put on its day by those
 * instants (`width_bucket`), so the days match the ones the page labels. The
 * instants are worked out here, with the runtime zone data that validated the
 * zone: PostgreSQL only compares UTC values, so a zone it does not know (or
 * reads otherwise, as a numeric offset) cannot fail or shift a count, and the
 * `(guild_id, <time>)` indexes still serve the filter.
 */
export async function readGuildStatistics(
	database: Database,
	request: StatisticsRequest,
): Promise<GuildStatistics> {
	const { days: length, timeZone, now } = request;
	const guildId = BigInt(request.guildId);
	// The keys of the window and of the day after it, each turned into its first instant.
	const today = dayKeyInTimeZone(now, timeZone);
	const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000)
		.toISOString()
		.slice(0, 10);
	const days = statisticsDayKeys(today, length);
	const starts = [...days, tomorrow].map((day) => utcText(startOfDayInTimeZone(day, timeZone)));
	const [from = ""] = starts;
	const until = utcText(startOfDayInTimeZone(tomorrow, timeZone));
	const thresholds = starts.join(",");
	const query = database.runtime();
	const { sql } = database.raw;

	const [caseDays, caseGroups, commandDays, topCommands, latency, reports, incidents] =
		await Promise.all([
			query.query(
				sql`SELECT width_bucket("created_at", string_to_array(${thresholds}, ',')::timestamp[])::int4 AS "day",
					count(*)::int4 AS "total"
				FROM "public"."ModerationAction"
				WHERE "guild_id" = ${guildId}::bigint
					AND "created_at" >= ${from}::timestamp AND "created_at" < ${until}::timestamp
				GROUP BY 1`
					.returnsRow({ day: "pg/int4@1", total: "pg/int4@1" })
					.build(),
			),
			query.query(
				sql`SELECT "action"::text AS "action", "metadata" AS "metadata", count(*)::int4 AS "total"
				FROM "public"."ModerationAction"
				WHERE "guild_id" = ${guildId}::bigint
					AND "created_at" >= ${from}::timestamp AND "created_at" < ${until}::timestamp
				GROUP BY 1, 2`
					.returnsRow({ action: "pg/text@1", metadata: "pg/int4@1", total: "pg/int4@1" })
					.build(),
			),
			query.query(
				sql`SELECT width_bucket("executed_at", string_to_array(${thresholds}, ',')::timestamp[])::int4 AS "day",
					count(*)::int4 AS "total",
					(count(*) FILTER (WHERE NOT "success"))::int4 AS "failed"
				FROM "public"."CommandLog"
				WHERE "guild_id" = ${guildId}::bigint
					AND "executed_at" >= ${from}::timestamp AND "executed_at" < ${until}::timestamp
				GROUP BY 1`
					.returnsRow({ day: "pg/int4@1", failed: "pg/int4@1", total: "pg/int4@1" })
					.build(),
			),
			query.query(
				sql`SELECT "command_name" AS "name",
					count(*)::int4 AS "total",
					(count(*) FILTER (WHERE NOT "success"))::int4 AS "failed"
				FROM "public"."CommandLog"
				WHERE "guild_id" = ${guildId}::bigint
					AND "executed_at" >= ${from}::timestamp AND "executed_at" < ${until}::timestamp
				GROUP BY 1
				ORDER BY 2 DESC, 1
				LIMIT ${STATISTICS_TOP_COMMANDS}`
					.returnsRow({ failed: "pg/int4@1", name: "pg/text@1", total: "pg/int4@1" })
					.build(),
			),
			query.query(
				sql`SELECT round(percentile_cont(0.5) WITHIN GROUP (ORDER BY "latency_ms"))::int4 AS "median",
					round(percentile_cont(0.95) WITHIN GROUP (ORDER BY "latency_ms"))::int4 AS "p95"
				FROM "public"."CommandLog"
				WHERE "guild_id" = ${guildId}::bigint
					AND "latency_ms" IS NOT NULL
					AND "executed_at" >= ${from}::timestamp AND "executed_at" < ${until}::timestamp`
					.returnsRow({
						median: { codecId: "pg/int4@1", nullable: true },
						p95: { codecId: "pg/int4@1", nullable: true },
					})
					.build(),
			),
			query.query(
				sql`SELECT count(*)::int4 AS "total"
				FROM "public"."Report"
				WHERE "guild_id" = ${guildId}::bigint
					AND "created_at" >= ${from}::timestamp AND "created_at" < ${until}::timestamp`
					.returnsRow({ total: "pg/int4@1" })
					.build(),
			),
			query.query(
				sql`SELECT count(*)::int4 AS "total"
				FROM "public"."AntiNukeIncident"
				WHERE "guild_id" = ${guildId}::bigint
					AND "created_at" >= ${from}::timestamp AND "created_at" < ${until}::timestamp`
					.returnsRow({ total: "pg/int4@1" })
					.build(),
			),
		]);

	return assembleGuildStatistics({
		caseDays: onDays(days, caseDays),
		caseGroups,
		commandDays: onDays(days, commandDays),
		days,
		incidents: incidents[0]?.total ?? 0,
		latency: latency[0] ?? null,
		reports: reports[0]?.total ?? 0,
		timeZone,
		topCommands,
	});
}

/** `YYYY-MM-DD HH:MM:SS.mmm`, the UTC text the `timestamp` columns compare with. */
function utcText(instant: Date): string {
	return instant.toISOString().replace("T", " ").replace("Z", "");
}

/** Names the day of each row grouped by `width_bucket`, whose buckets count from 1. */
function onDays<Row extends { day: number }>(
	days: ReadonlyArray<string>,
	rows: ReadonlyArray<Row>,
): Array<Omit<Row, "day"> & { day: string }> {
	return rows.flatMap((row) => {
		const day = days[row.day - 1];
		return day === undefined ? [] : [{ ...row, day }];
	});
}

interface StatisticsRows {
	days: Array<string>;
	timeZone: string;
	caseDays: ReadonlyArray<{ day: string; total: number }>;
	caseGroups: ReadonlyArray<{ action: string; metadata: number; total: number }>;
	commandDays: ReadonlyArray<{ day: string; total: number; failed: number }>;
	topCommands: ReadonlyArray<{ name: string; total: number; failed: number }>;
	latency: { median: number | null; p95: number | null } | null;
	reports: number;
	incidents: number;
}

/** Shapes the counted rows into the answer of the route. */
export function assembleGuildStatistics(rows: StatisticsRows): GuildStatistics {
	const { days } = rows;
	const sum = (values: ReadonlyArray<number>) =>
		values.reduce((total, value) => total + value, 0);
	const casesDaily = fillDaily(days, rows.caseDays, (row) => row.total);
	const commandsDaily = fillDaily(days, rows.commandDays, (row) => row.total);
	const commandsDailyFailed = fillDaily(days, rows.commandDays, (row) => row.failed);
	const { median, p95 } = rows.latency ?? { median: null, p95: null };

	return {
		cases: {
			daily: casesDaily,
			total: sum(casesDaily),
			types: countCasesByType(
				rows.caseGroups.flatMap(({ action, metadata, total }) =>
					isModerationActionName(action) ? [{ action, metadata, total }] : [],
				),
			),
		},
		commands: {
			daily: commandsDaily,
			dailyFailed: commandsDailyFailed,
			failed: sum(commandsDailyFailed),
			latency: median === null || p95 === null ? null : { median, p95 },
			top: rows.topCommands.map(({ name, total, failed }) => ({ failed, name, total })),
			total: sum(commandsDaily),
		},
		days,
		incidents: { total: rows.incidents },
		reports: { total: rows.reports },
		timeZone: rows.timeZone,
	};
}

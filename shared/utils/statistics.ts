import type { ModerationActionName, ModerationTypeName } from "../types/moderation-types";
import { decodeModerationRecord } from "../types/moderation-types";

/** The windows the Statistics section offers, in days, the current day included. */
export const STATISTICS_WINDOWS = [7, 30, 90] as const;

export type StatisticsWindow = (typeof STATISTICS_WINDOWS)[number];

/** The most commands the Statistics section ranks. */
export const STATISTICS_TOP_COMMANDS = 10;

/** The cases of one type in the window, the ones that reverse an earlier case apart. */
export interface StatisticsCaseType {
	type: ModerationTypeName | "Unknown";
	/** The cases reverse an earlier one: an unban, an unmute, a removed warning. */
	undo: boolean;
	count: number;
}

/** The runs of one command in the window. */
export interface StatisticsCommand {
	name: string;
	total: number;
	failed: number;
}

/**
 * What `GET /api/guilds/:guild/statistics` answers: counts of the rows the bot
 * wrote in the window, nothing estimated. The daily arrays hold one entry for
 * each key of `days`, in that order.
 */
export interface GuildStatistics {
	/** The calendar days of the window in `timeZone`, `YYYY-MM-DD`, oldest first. */
	days: Array<string>;
	timeZone: string;
	cases: {
		total: number;
		daily: Array<number>;
		types: Array<StatisticsCaseType>;
	};
	commands: {
		total: number;
		failed: number;
		daily: Array<number>;
		dailyFailed: Array<number>;
		top: Array<StatisticsCommand>;
		/** Milliseconds, over the runs that recorded one; `null` when none did. */
		latency: { median: number; p95: number } | null;
	};
	reports: { total: number };
	incidents: { total: number };
}

const DAY_KEY_PATTERN = /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})$/u;

/** Whether `timeZone` is an IANA zone this runtime knows, such as `Europe/Rome`. */
export function isTimeZone(timeZone: string): boolean {
	try {
		return new Intl.DateTimeFormat("en-US", { timeZone }).resolvedOptions().timeZone !== "";
	} catch {
		// `RangeError` is the runtime's only answer to a zone it does not know.
		return false;
	}
}

/** The calendar day of `instant` in `timeZone`, `YYYY-MM-DD`. */
export function dayKeyInTimeZone(instant: Date, timeZone: string): string {
	const parts = new Intl.DateTimeFormat("en-US", {
		day: "2-digit",
		month: "2-digit",
		timeZone,
		year: "numeric",
	}).formatToParts(instant);
	const part = (type: Intl.DateTimeFormatPartTypes) =>
		parts.find((item) => item.type === type)?.value ?? "";
	return `${part("year")}-${part("month")}-${part("day")}`;
}

/** How far the wall clock of `timeZone` is ahead of UTC at `instant`, in milliseconds. */
function zoneOffset(instant: number, timeZone: string): number {
	const parts = new Intl.DateTimeFormat("en-US", {
		day: "numeric",
		hour: "numeric",
		hourCycle: "h23",
		minute: "numeric",
		month: "numeric",
		second: "numeric",
		timeZone,
		year: "numeric",
	}).formatToParts(instant);
	const part = (type: Intl.DateTimeFormatPartTypes) =>
		Number(parts.find((item) => item.type === type)?.value ?? 0);
	const wallClock = Date.UTC(
		part("year"),
		part("month") - 1,
		part("day"),
		part("hour"),
		part("minute"),
		part("second"),
	);
	return wallClock - Math.floor(instant / 1000) * 1000;
}

/**
 * The first instant of the calendar day `dayKey` in `timeZone`: its midnight,
 * or the moment the clock jumps to when a change skips midnight. Only the
 * runtime's zone data is read, so PostgreSQL never has to know the zone.
 */
export function startOfDayInTimeZone(dayKey: string, timeZone: string): Date {
	const midnight = DAY_KEY_PATTERN.test(dayKey) ? Date.parse(`${dayKey}T00:00:00Z`) : Number.NaN;
	if (Number.isNaN(midnight)) {
		throw new RangeError(`Expected a YYYY-MM-DD day, got "${dayKey}"`);
	}
	// The offset at the guess can differ from the one at the answer across a
	// clock change, so a second pass corrects it. The earliest candidate that
	// still falls on the day is its first instant.
	const first = midnight - zoneOffset(midnight, timeZone);
	const second = midnight - zoneOffset(first, timeZone);
	const onDay = [first, second]
		.filter((candidate) => dayKeyInTimeZone(new Date(candidate), timeZone) === dayKey)
		.toSorted((a, b) => a - b);
	return new Date(onDay[0] ?? Math.max(first, second));
}

/**
 * The `days` calendar days that end on `lastKey`, oldest first. The keys are
 * dates, not instants: the arithmetic runs in UTC so that no clock change
 * makes a day appear twice or not at all.
 */
export function statisticsDayKeys(lastKey: string, days: number): Array<string> {
	const match = DAY_KEY_PATTERN.exec(lastKey);
	if (!match?.groups) {
		throw new RangeError(`Expected a YYYY-MM-DD day, got "${lastKey}"`);
	}
	const { year, month, day } = match.groups;
	const last = Date.UTC(Number(year), Number(month) - 1, Number(day));
	return Array.from({ length: days }, (_, index) =>
		new Date(last - (days - 1 - index) * 86_400_000).toISOString().slice(0, 10),
	);
}

/**
 * One value for each of `days`, read from the rows of a query grouped by day.
 * A day without a row is `0`; a row for a day outside the window is ignored.
 */
export function fillDaily<Row extends { day: string }>(
	days: ReadonlyArray<string>,
	rows: ReadonlyArray<Row>,
	value: (row: Row) => number,
): Array<number> {
	const byDay = new Map(rows.map((row) => [row.day, value(row)]));
	return days.map((day) => byDay.get(day) ?? 0);
}

/**
 * Counts the cases of each type from rows grouped by their stored `action` and
 * `metadata`, decoded the way the cases list decodes them. Busiest first, then
 * by type, the reversals after the cases they reverse.
 */
export function countCasesByType(
	groups: ReadonlyArray<{ action: ModerationActionName; metadata: number; total: number }>,
): Array<StatisticsCaseType> {
	const counts = new Map<string, StatisticsCaseType>();
	for (const group of groups) {
		const { type, metadata } = decodeModerationRecord(group.action, group.metadata);
		const key = `${type}:${metadata.undo}`;
		const entry = counts.get(key) ?? { count: 0, type, undo: metadata.undo };
		entry.count += group.total;
		counts.set(key, entry);
	}
	return [...counts.values()].toSorted(
		(a, b) =>
			b.count - a.count || a.type.localeCompare(b.type) || Number(a.undo) - Number(b.undo),
	);
}

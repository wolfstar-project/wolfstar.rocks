import { MODERATION_TYPE_ENCODED_MARKER } from "#shared/types/moderation-types";
import {
	countCasesByType,
	dayKeyInTimeZone,
	fillDaily,
	isTimeZone,
	startOfDayInTimeZone,
	statisticsDayKeys,
} from "#shared/utils/statistics";
import { describe, expect, it } from "vitest";

describe("statisticsDayKeys", () => {
	it("lists the days that end on the given one, oldest first", () => {
		expect(statisticsDayKeys("2026-03-02", 4)).toStrictEqual([
			"2026-02-27",
			"2026-02-28",
			"2026-03-01",
			"2026-03-02",
		]);
	});

	it("keeps every day once across a clock change", () => {
		// Europe moves its clocks on 29 March 2026.
		const keys = statisticsDayKeys("2026-03-30", 3);
		expect(keys).toStrictEqual(["2026-03-28", "2026-03-29", "2026-03-30"]);
	});

	it("refuses a key that is not a day", () => {
		expect(() => statisticsDayKeys("2026-3-2", 7)).toThrow(RangeError);
	});
});

describe("dayKeyInTimeZone", () => {
	it("names the day of the instant in the zone, not in UTC", () => {
		const instant = new Date("2026-12-11T23:30:00Z");
		expect(dayKeyInTimeZone(instant, "UTC")).toBe("2026-12-11");
		expect(dayKeyInTimeZone(instant, "Europe/Rome")).toBe("2026-12-12");
		expect(dayKeyInTimeZone(instant, "America/Los_Angeles")).toBe("2026-12-11");
	});
});

describe("isTimeZone", () => {
	it("accepts an IANA zone and refuses anything else", () => {
		expect(isTimeZone("Europe/Rome")).toBe(true);
		expect(isTimeZone("UTC")).toBe(true);
		expect(isTimeZone("Mars/Olympus")).toBe(false);
		expect(isTimeZone("'; DROP TABLE x; --")).toBe(false);
	});
});

describe("startOfDayInTimeZone", () => {
	it.each([
		["a winter day in Rome", "2026-12-11", "Europe/Rome", "2026-12-10T23:00:00.000Z"],
		[
			"the day Rome moves to summer time",
			"2026-03-29",
			"Europe/Rome",
			"2026-03-28T23:00:00.000Z",
		],
		["the day after it", "2026-03-30", "Europe/Rome", "2026-03-29T22:00:00.000Z"],
		[
			"a half-hour zone by its legacy name",
			"2026-12-11",
			"Asia/Calcutta",
			"2026-12-10T18:30:00.000Z",
		],
		["a fixed offset, east of UTC", "2026-12-11", "+05:00", "2026-12-10T19:00:00.000Z"],
		[
			"a day whose midnight does not exist",
			"2026-09-06",
			"America/Santiago",
			"2026-09-06T04:00:00.000Z",
		],
	])("finds the first instant of %s", (_name, day, timeZone, expected) => {
		expect(startOfDayInTimeZone(day, timeZone).toISOString()).toBe(expected);
	});
});

describe("fillDaily", () => {
	it("gives a quiet day 0 and ignores a day outside the window", () => {
		const days = ["2026-12-09", "2026-12-10", "2026-12-11"];
		const rows = [
			{ day: "2026-12-08", total: 9 },
			{ day: "2026-12-11", total: 4 },
			{ day: "2026-12-09", total: 2 },
		];
		expect(fillDaily(days, rows, (row) => row.total)).toStrictEqual([2, 0, 4]);
	});
});

describe("countCasesByType", () => {
	const encoded = (typeIndex: number, flags = 0) =>
		MODERATION_TYPE_ENCODED_MARKER | (typeIndex << 8) | flags;

	it("decodes the type from the metadata and sums the groups of each type", () => {
		// Ban is type 0 and Warning type 6 in the bot's order; flag 1 is an undo.
		const result = countCasesByType([
			{ action: "Ban", metadata: encoded(0), total: 3 },
			{ action: "Ban", metadata: encoded(0, 1 << 4), total: 2 },
			{ action: "AddWarning", metadata: encoded(6), total: 7 },
			{ action: "Ban", metadata: encoded(0, 1), total: 1 },
		]);
		expect(result).toStrictEqual([
			{ count: 7, type: "Warning", undo: false },
			{ count: 5, type: "Ban", undo: false },
			{ count: 1, type: "Ban", undo: true },
		]);
	});

	it("reads an unmarked row from its action, an unban as a reversed ban", () => {
		expect(
			countCasesByType([
				{ action: "Unban", metadata: 0, total: 2 },
				{ action: "Kick", metadata: 0, total: 2 },
			]),
		).toStrictEqual([
			{ count: 2, type: "Ban", undo: true },
			{ count: 2, type: "Kick", undo: false },
		]);
	});
});

import { describe, expect, it } from "vitest";
import {
	ACTIVITY_BUSIEST_FILL,
	ACTIVITY_QUIET_FILL,
	activityChart,
	activityDays,
	activityFill,
	activityMax,
} from "~/utils/activity-chart";

describe("activityDays", () => {
	it("pairs each day with its count and names it in the locale", () => {
		expect(
			activityDays(["2026-12-05", "2026-12-06"], [3, 0], {
				format: "weekday",
				locale: "en-US",
			}),
		).toStrictEqual([
			{ count: 3, key: "2026-12-05", label: "Sat" },
			{ count: 0, key: "2026-12-06", label: "Sun" },
		]);
	});

	it("names a date by its month and day, the same day whatever the offset", () => {
		const [day] = activityDays(["2026-12-01"], [1], { format: "date", locale: "en-US" });
		expect(day?.label).toBe("Dec 1");
	});

	it("gives a day without a count 0", () => {
		const [day] = activityDays(["2026-12-01"], [], { format: "date", locale: "en-US" });
		expect(day?.count).toBe(0);
	});
});

describe("activity chart", () => {
	const week = [0, 3, 5, 5, 1, 0, 2].map((count, index) => ({
		count,
		key: `2026-10-${8 + index}`,
		label: `d${index}`,
	}));
	const quiet = week.map((day) => ({ ...day, count: 0 }));

	it("draws the busiest days in the full colour and the others in a tint", () => {
		const fill = activityFill(week);

		expect(week.map((day) => fill(day))).toStrictEqual([
			ACTIVITY_QUIET_FILL,
			ACTIVITY_QUIET_FILL,
			ACTIVITY_BUSIEST_FILL,
			ACTIVITY_BUSIEST_FILL,
			ACTIVITY_QUIET_FILL,
			ACTIVITY_QUIET_FILL,
			ACTIVITY_QUIET_FILL,
		]);
	});

	it("highlights no day of a quiet week", () => {
		const fill = activityFill(quiet);

		expect(quiet.map((day) => fill(day))).toStrictEqual(quiet.map(() => ACTIVITY_QUIET_FILL));
	});

	it("leaves room over the busiest bar, and never collapses the axis to [0, 0]", () => {
		expect(activityMax(week)).toBeCloseTo(6);
		expect(activityMax(quiet)).toBe(1);
		expect(activityMax([])).toBe(1);
	});

	it("is a chart of a bar, a count and a baseline mark, with no y axis", () => {
		const chart = activityChart(week, String);

		expect(chart.marks).toHaveLength(3);
		expect(chart.scales?.y?.axis).toBe(false);
	});

	it("drops the counts over the bars when asked, for a window too long to hold them", () => {
		const chart = activityChart(week, String, { values: false });

		expect(chart.marks).toHaveLength(2);
	});
});

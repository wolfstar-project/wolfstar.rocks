import { barY, defineChart, ruleY, text } from "@tanstack/charts";
import { scaleBand } from "@tanstack/charts/scales/band";
import { scaleLinear } from "@tanstack/charts/scales/linear";

export interface ActivityDay {
	/** Calendar day, `YYYY-MM-DD`. */
	key: string;
	/** The day as the axis names it, in the requested locale. */
	label: string;
	count: number;
}

/**
 * The bars of a chart from the days of a statistics answer and one count for
 * each. A day key names a date, not an instant, so it is formatted in UTC: the
 * label is the day the server counted, whatever the browser's offset.
 */
export function activityDays(
	keys: ReadonlyArray<string>,
	counts: ReadonlyArray<number>,
	options: { locale?: string; format: "weekday" | "date" },
): Array<ActivityDay> {
	const formatter = new Intl.DateTimeFormat(
		options.locale,
		options.format === "weekday"
			? { timeZone: "UTC", weekday: "short" }
			: { day: "numeric", month: "short", timeZone: "UTC" },
	);
	return keys.map((key, index) => ({
		count: counts[index] ?? 0,
		key,
		label: formatter.format(new Date(`${key}T00:00:00Z`)),
	}));
}

/** The widest a bar of the chart gets, whatever the width of the card. */
const BAR_MAX_WIDTH = 44;

/** The bar of the busiest day is in the full colour, the others in a tint of it. */
export const ACTIVITY_BUSIEST_FILL = "var(--color-primary)";
export const ACTIVITY_QUIET_FILL =
	"color-mix(in srgb, var(--color-primary) 45%, var(--field-surface))";

/** The highest count of one day in the window, `0` for a quiet window. */
function busiestActivity(days: ReadonlyArray<ActivityDay>): number {
	return Math.max(0, ...days.map((day) => day.count));
}

/** The colour of the bar of a day: a quiet week highlights no day. */
export function activityFill(days: ReadonlyArray<ActivityDay>) {
	const busiest = busiestActivity(days);
	return (day: ActivityDay) =>
		busiest > 0 && day.count === busiest ? ACTIVITY_BUSIEST_FILL : ACTIVITY_QUIET_FILL;
}

/** The top of the y axis: room over the busiest bar for its count, and never `[0, 0]`. */
export function activityMax(days: ReadonlyArray<ActivityDay>): number {
	return Math.max(1, busiestActivity(days) * 1.2);
}

/**
 * A chart of counts per day for `UChart`'s `definition`, as the console
 * mockup draws it: narrow bars, the busiest day in the full colour and the
 * others in a tint of it, no y axis and no grid. A week carries its count over
 * each bar; a longer window has no room for them, so its axis drops the labels
 * that would collide and the counts stay in the chart's label and table.
 * `UChart`'s own bar chart stretches each bar across its day and has no
 * labels on bars.
 */
export function activityChart(
	days: ReadonlyArray<ActivityDay>,
	formatCount: (value: number) => string,
	options: { values?: boolean } = {},
) {
	const values = options.values ?? true;
	const bars = barY(days, {
		x: "label",
		y: "count",
		fill: activityFill(days),
		maxThickness: BAR_MAX_WIDTH,
		radius: { end: 4 },
	});
	const counts = text(days, {
		x: "label",
		y: "count",
		text: (day) => formatCount(day.count),
		dy: -8,
		fill: "var(--ui-text-toned)",
	});
	const band = () => scaleBand().padding(0.2);
	const thinLabels = { tickLabels: { thin: { priority: "ends" as const } } };
	return defineChart({
		marks: values ? [bars, counts, ruleY([0])] : [bars, ruleY([0])],
		scales: {
			x: values ? { scale: band } : { scale: band, axis: thinLabels },
			y: { scale: scaleLinear().domain([0, activityMax(days)]), axis: false },
		},
	});
}

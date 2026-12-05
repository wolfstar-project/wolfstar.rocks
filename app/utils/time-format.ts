import type { SelectOption } from "~/components/select/Base.vue";
import { SETTING_CHOICES } from "#shared/utils/settings-choices";

/** The style the bot writes dates in until a server chooses another, as it stores it. */
export const DEFAULT_TIME_FORMAT = "ShortDateTime";

type TimeFormatName = (typeof SETTING_CHOICES.timeFormat)[number];

/**
 * What each style of a Discord timestamp looks like in `Intl` terms: `f`, `F`,
 * `d`, `D`, `t` and `T` of Discord's `<t:…>`, which every member sees in their
 * own language and time zone.
 */
const TIME_FORMAT_STYLES = {
	LongDate: { dateStyle: "long" },
	LongDateTime: { dateStyle: "full", timeStyle: "short" },
	LongTime: { timeStyle: "medium" },
	ShortDate: { dateStyle: "short" },
	ShortDateTime: { dateStyle: "long", timeStyle: "short" },
	ShortTime: { timeStyle: "short" },
} as const satisfies Record<TimeFormatName, Intl.DateTimeFormatOptions>;

/** The translated name of each style. */
const TIME_FORMAT_LABELS = {
	LongDate: "guild_settings.general.time_format_options.long_date",
	LongDateTime: "guild_settings.general.time_format_options.long_date_time",
	LongTime: "guild_settings.general.time_format_options.long_time",
	ShortDate: "guild_settings.general.time_format_options.short_date",
	ShortDateTime: "guild_settings.general.time_format_options.short_date_time",
	ShortTime: "guild_settings.general.time_format_options.short_time",
} as const satisfies Record<TimeFormatName, string>;

function isTimeFormat(value: string): value is TimeFormatName {
	return Object.hasOwn(TIME_FORMAT_STYLES, value);
}

/**
 * `now` written the way the bot writes `format`, such as "December 1, 2026 8:34 PM",
 * in `locale` and, when given, `timeZone` (the browser's own otherwise, as Discord
 * shows it). `null` for a style the dashboard does not know.
 */
export function formatTimeFormatExample(
	format: string,
	now: Date,
	locale: string,
	timeZone?: string,
): string | null {
	if (!isTimeFormat(format)) return null;
	try {
		return new Intl.DateTimeFormat(locale, { ...TIME_FORMAT_STYLES[format], timeZone }).format(
			now,
		);
	} catch {
		return null;
	}
}

/** The styles of the time format setting, each with an example of today next to its name. */
export function timeFormatOptions(
	translate: (key: (typeof TIME_FORMAT_LABELS)[TimeFormatName]) => string,
	now: Date,
	locale: string,
	timeZone?: string,
): SelectOption[] {
	return SETTING_CHOICES.timeFormat.map((format) => ({
		label: translate(TIME_FORMAT_LABELS[format]),
		note: formatTimeFormatExample(format, now, locale, timeZone) ?? undefined,
		value: format,
	}));
}

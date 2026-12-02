import { describe, expect, it } from "vitest";
import {
	DEFAULT_TIME_FORMAT,
	formatTimeFormatExample,
	timeFormatOptions,
} from "~/utils/time-format";

const NOW = new Date("2026-12-01T20:34:00Z");

describe("formatTimeFormatExample", () => {
	it("writes each style the way Discord's timestamp does", () => {
		const write = (format: string) => formatTimeFormatExample(format, NOW, "en-US", "UTC");

		expect(write("ShortDateTime")).toBe("December 1, 2026 at 8:34 PM");
		expect(write("LongDateTime")).toBe("Tuesday, December 1, 2026 at 8:34 PM");
		expect(write("ShortDate")).toBe("12/1/26");
		expect(write("LongDate")).toBe("December 1, 2026");
		expect(write("ShortTime")).toBe("8:34 PM");
		expect(write("LongTime")).toBe("8:34:00 PM");
	});

	it("follows the locale", () => {
		expect(formatTimeFormatExample("LongDate", NOW, "it-IT", "UTC")).toBe("1 dicembre 2026");
	});

	it("gives nothing for a style the bot does not have", () => {
		expect(formatTimeFormatExample("Relative", NOW, "en-US", "UTC")).toBeNull();
		expect(formatTimeFormatExample("toString", NOW, "en-US", "UTC")).toBeNull();
	});
});

describe("timeFormatOptions", () => {
	const options = timeFormatOptions((key) => key, NOW, "en-US", "UTC");

	it("offers the six styles, the default first", () => {
		expect(options.map((option) => option.value)).toStrictEqual([
			"ShortDateTime",
			"LongDateTime",
			"ShortDate",
			"LongDate",
			"ShortTime",
			"LongTime",
		]);
		expect(options[0]?.value).toBe(DEFAULT_TIME_FORMAT);
	});

	it("shows an example next to each name", () => {
		expect(options[3]).toStrictEqual({
			label: "guild_settings.general.time_format_options.long_date",
			note: "December 1, 2026",
			value: "LongDate",
		});
	});
});

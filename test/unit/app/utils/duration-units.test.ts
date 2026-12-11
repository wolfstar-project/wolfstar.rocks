import { describe, expect, it } from "vitest";
import { formatCompactDuration, parseDuration, spellDuration } from "~/utils/duration-units";

const duration = (milliseconds: number) => ({ _tag: "Duration", milliseconds });

describe("parseDuration", () => {
	it("adds up every unit of a mixed duration", () => {
		expect(parseDuration("1h 20m")).toStrictEqual(duration(4_800_000));
		expect(parseDuration("1h20m")).toStrictEqual(duration(4_800_000));
		expect(parseDuration("2d, 3h 4m 5s")).toStrictEqual(duration(183_845_000));
		expect(parseDuration(" 1 Hour 20 MINUTES ")).toStrictEqual(duration(4_800_000));
	});

	it("reads a fraction with a point or a comma", () => {
		expect(parseDuration("1.5h")).toStrictEqual(duration(5_400_000));
		expect(parseDuration("1,5h")).toStrictEqual(duration(5_400_000));
		expect(parseDuration("1.5s")).toStrictEqual(duration(1500));
	});

	it("reads a number alone as minutes", () => {
		expect(parseDuration("45")).toStrictEqual(duration(2_700_000));
	});

	it("tells an empty field from one it cannot read", () => {
		expect(parseDuration("   ")).toStrictEqual({ _tag: "Empty" });
		expect(parseDuration("1 ora")).toStrictEqual({ _tag: "Invalid" });
		expect(parseDuration("1h 20")).toStrictEqual({ _tag: "Invalid" });
		expect(parseDuration("h")).toStrictEqual({ _tag: "Invalid" });
		expect(parseDuration("-5m")).toStrictEqual({ _tag: "Invalid" });
		expect(parseDuration("9".repeat(20) + "d")).toStrictEqual({ _tag: "Invalid" });
	});
});

describe("formatCompactDuration", () => {
	it("writes every unit that is not zero", () => {
		expect(formatCompactDuration(4_800_000)).toBe("1h 20m");
		expect(formatCompactDuration(86_400_000)).toBe("1d");
		expect(formatCompactDuration(90_061_000)).toBe("1d 1h 1m 1s");
		expect(formatCompactDuration(0)).toBe("0s");
	});

	// A value loaded into a field is written back as soon as it is read, so the
	// text must give back the exact duration, the largest allowed included.
	it("gives back the exact duration when the field reads it again", () => {
		for (const milliseconds of [1500, 61_500, 4_800_000, 2_147_483_647]) {
			expect(parseDuration(formatCompactDuration(milliseconds))).toStrictEqual(
				duration(milliseconds),
			);
		}
	});
});

describe("spellDuration", () => {
	it("spells each unit in the locale", () => {
		expect(spellDuration(4_800_000, "en-US")).toBe("1 hour, 20 minutes");
		expect(spellDuration(86_400_000, "en-US")).toBe("1 day");
		expect(spellDuration(0, "en-US")).toBe("0 seconds");
		expect(spellDuration(4_800_000, "en-US", "narrow")).toBe("1h 20m");
	});
});

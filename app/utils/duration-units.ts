type DurationUnit = "day" | "hour" | "minute" | "second";

const UNITS = [
	{ unit: "day", milliseconds: 86_400_000, suffix: "d" },
	{ unit: "hour", milliseconds: 3_600_000, suffix: "h" },
	{ unit: "minute", milliseconds: 60_000, suffix: "m" },
	{ unit: "second", milliseconds: 1000, suffix: "s" },
] as const satisfies readonly { unit: DurationUnit; milliseconds: number; suffix: string }[];

const UNIT_WORDS: Record<string, number> = {
	d: 86_400_000,
	day: 86_400_000,
	days: 86_400_000,
	h: 3_600_000,
	hr: 3_600_000,
	hrs: 3_600_000,
	hour: 3_600_000,
	hours: 3_600_000,
	m: 60_000,
	min: 60_000,
	mins: 60_000,
	minute: 60_000,
	minutes: 60_000,
	s: 1000,
	sec: 1000,
	secs: 1000,
	second: 1000,
	seconds: 1000,
};

interface DurationPart {
	unit: DurationUnit;
	amount: number;
	suffix: string;
}

/**
 * `4_800_000` as `1 hour` and `20 minutes`: every unit that is not zero. A
 * rest under a second stays on the seconds as a fraction, so the parts add
 * up to the exact duration.
 */
function durationParts(milliseconds: number): DurationPart[] {
	if (!Number.isFinite(milliseconds) || milliseconds <= 0) return [];
	const parts: DurationPart[] = [];
	let rest = milliseconds;
	for (const { unit, milliseconds: size, suffix } of UNITS) {
		const amount = unit === "second" ? rest / size : Math.floor(rest / size);
		if (amount > 0) parts.push({ unit, amount, suffix });
		rest -= Math.floor(amount) * size;
	}
	return parts;
}

/** `4_800_000` as `1h 20m`: the form a rule card shows and the field reads back. */
export function formatCompactDuration(milliseconds: number): string {
	const parts = durationParts(milliseconds);
	if (parts.length === 0) return "0s";
	return parts.map(({ amount, suffix }) => `${amount}${suffix}`).join(" ");
}

/** `4_800_000` as "1 hour, 20 minutes" (`long`) or "1h 20m" (`narrow`), in `locale`. */
export function spellDuration(
	milliseconds: number,
	locale: string,
	style: "long" | "narrow" = "long",
): string {
	const parts = durationParts(milliseconds);
	const shown = parts.length > 0 ? parts : [{ unit: "second" as const, amount: 0 }];
	const words = shown.map(({ unit, amount }) =>
		new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: style }).format(amount),
	);
	return new Intl.ListFormat(locale, { type: "unit", style }).format(words);
}

export type DurationReading =
	| { _tag: "Duration"; milliseconds: number }
	| { _tag: "Empty" }
	| { _tag: "Invalid" };

const TOKEN = /(\d+(?:[.,]\d+)?)\s*([a-z]*)/y;
const SEPARATOR = /[\s,]*/y;

/**
 * Reads what an administrator types in a duration field: `1h 20m`, `1h20m`,
 * `90 min`, `1.5h`. Each number takes the unit after it; a number alone is
 * minutes, the unit the field offered before it read text.
 */
export function parseDuration(text: string): DurationReading {
	const input = text.trim().toLowerCase();
	if (input === "") return { _tag: "Empty" };

	const tokens: { amount: number; unit: string }[] = [];
	let index = 0;
	while (index < input.length) {
		TOKEN.lastIndex = index;
		const match = TOKEN.exec(input);
		if (!match) return { _tag: "Invalid" };
		tokens.push({ amount: Number(match[1]?.replace(",", ".")), unit: match[2] ?? "" });
		SEPARATOR.lastIndex = TOKEN.lastIndex;
		SEPARATOR.exec(input);
		index = SEPARATOR.lastIndex;
	}

	const [only] = tokens;
	if (tokens.length === 1 && only?.unit === "") {
		return toReading(only.amount * 60_000);
	}

	let total = 0;
	for (const { amount, unit } of tokens) {
		const size = UNIT_WORDS[unit];
		if (size === undefined) return { _tag: "Invalid" };
		total += amount * size;
	}
	return toReading(total);
}

function toReading(milliseconds: number): DurationReading {
	if (!Number.isSafeInteger(Math.round(milliseconds))) return { _tag: "Invalid" };
	return { _tag: "Duration", milliseconds: Math.round(milliseconds) };
}

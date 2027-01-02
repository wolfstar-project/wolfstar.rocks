import type { TolgeeDictionary } from "./tolgee-dictionary.ts";
import { withoutSchemaPointer } from "./tolgee-dictionary.ts";

/**
 * Why a pulled value did not replace the repository's own value.
 *
 * - `blank`: Tolgee holds no translation (null). The repository may well have one
 *   Tolgee never received, so a pull must not wipe it.
 * - `stale-source`: Tolgee's English text for the key is not the repository's, so
 *   the translation answers an older sentence. It stays out until `tolgee push`
 *   brings the platform's source up to date.
 * - `placeholders`: the `{name}` set differs from the English source.
 * - `english-copy`: the value is the English text stored as a translation, in any
 *   letter case. A loanword may differ only by case (`CAPTCHA`), so a single word
 *   still lands when it replaces no translation.
 * - `banned-term`: the value brings in a word `GLOSSARY.md` bans (guild, login).
 */
export type KeptReason = "blank" | "stale-source" | "placeholders" | "english-copy" | "banned-term";

export interface KeptValue {
	path: string;
	reason: KeptReason;
	pulled: string;
	kept: string;
}

export interface MergeInput {
	/** Nuxt locale directory, such as `it-IT` or `en-GB`. */
	locale: string;
	/** What the platform holds for this locale. */
	pulled: TolgeeDictionary;
	/** What the repository holds for this locale now. */
	local?: TolgeeDictionary;
	/** The repository's English source, the authority for placeholders and wording. */
	reference?: TolgeeDictionary;
	/** What the platform holds as English, to tell a stale translation from a current one. */
	pulledReference?: TolgeeDictionary;
}

export interface MergeResult {
	dictionary: TolgeeDictionary;
	kept: KeptValue[];
	/** Paths whose vue-i18n literal escapes were replaced with the plain character. */
	unescaped: string[];
}

/**
 * vue-i18n's literal escapes. Nuxt I18n Micro does not understand them and
 * renders them verbatim (`your{'@'}email.com`), see docs/arch/i18n.md.
 */
const LITERAL_ESCAPES: readonly (readonly [string, string])[] = [
	["{'@'}", "@"],
	["{'|'}", "|"],
];

/**
 * Words `GLOSSARY.md` bans in user-facing copy. They are only compared against
 * the English source: a locale may carry the word when `en` does (`en` says
 * "login security"), but a translation that introduces it is a regression.
 */
const BANNED_TERMS: readonly { name: string; pattern: RegExp }[] = [
	{ name: "guild", pattern: /\bguilds?\b/i },
	{ name: "login", pattern: /\blog[ -]?in\b/i },
	{ name: "gremio", pattern: /\bgremios?\b/i },
];

const PLACEHOLDER = /\{\s*([\w.-]+)\s*\}/g;

export function unescapeLiterals(value: string): string {
	return LITERAL_ESCAPES.reduce(
		(text, [escaped, plain]) => text.replaceAll(escaped, plain),
		value,
	);
}

function placeholdersOf(value: string): string {
	return [...new Set(Array.from(value.matchAll(PLACEHOLDER), (match) => match[1]))]
		.toSorted()
		.join(",");
}

function bannedTermsOf(value: string): Set<string> {
	const text = value.replaceAll(PLACEHOLDER, " ");
	return new Set(
		BANNED_TERMS.filter(({ pattern }) => pattern.test(text)).map(({ name }) => name),
	);
}

function introducesBannedTerm(value: string, reference: string): boolean {
	const allowed = bannedTermsOf(reference);
	return [...bannedTermsOf(value)].some((term) => !allowed.has(term));
}

function isEnglishFamily(locale: string): boolean {
	return locale === "en" || locale.startsWith("en-");
}

function sameIgnoringCase(a: string, b: string): boolean {
	return a.toLowerCase() === b.toLowerCase();
}

function wordCount(value: string): number {
	return value
		.replaceAll(PLACEHOLDER, " ")
		.split(/\s+/)
		.filter((word) => /\p{L}/u.test(word)).length;
}

function isEnglishCopy(value: string, reference: string, kept: string): boolean {
	if (value === reference) return /\p{L}/u.test(value);
	if (!sameIgnoringCase(value, reference)) return false;
	const replacesTranslation = kept !== "" && !sameIgnoringCase(kept, reference);
	return replacesTranslation || wordCount(value) > 1;
}

function asString(value: unknown): string | undefined {
	return typeof value === "string" ? value : undefined;
}

function asDictionary(value: unknown): TolgeeDictionary | undefined {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as TolgeeDictionary)
		: undefined;
}

interface LeafContext {
	locale: string;
	kept: string;
	reference?: string;
	pulledReference?: string;
}

/** Decide one pulled string. `value` is what the merged file carries. */
function resolveLeaf(
	pulledRaw: string,
	context: LeafContext,
): { value: string; reason?: KeptReason; unescaped: boolean } {
	const { locale, kept, reference, pulledReference } = context;
	const pulled = unescapeLiterals(pulledRaw);
	const unescaped = pulled !== pulledRaw;
	const keep = (reason: KeptReason) => ({ value: kept, reason, unescaped: false });

	if (pulled === kept) return { value: pulled, unescaped };
	if (pulled === "") return keep("blank");
	if (reference === undefined) return { value: pulled, unescaped };

	if (pulledReference !== undefined && unescapeLiterals(pulledReference) !== reference) {
		return keep("stale-source");
	}
	if (placeholdersOf(pulled) !== placeholdersOf(reference)) return keep("placeholders");
	if (!isEnglishFamily(locale) && isEnglishCopy(pulled, reference, kept)) {
		return keep("english-copy");
	}
	if (introducesBannedTerm(pulled, reference)) return keep("banned-term");
	return { value: pulled, unescaped };
}

/**
 * Merge a Tolgee export of one locale and namespace onto the repository's copy.
 *
 * A pull used to replace the file wholesale, so whatever the platform held won:
 * blanks wiped translations, an older English source brought back retired
 * wording, and escapes written before the Micro migration came back. Here the
 * repository's value stays unless the pulled one passes every check, and keys
 * the platform lacks keep the repository's value.
 */
export function mergePulledDictionary(input: MergeInput): MergeResult {
	const kept: KeptValue[] = [];
	const unescaped: string[] = [];

	function walk(
		pulled: TolgeeDictionary,
		local: TolgeeDictionary | undefined,
		reference: TolgeeDictionary | undefined,
		pulledReference: TolgeeDictionary | undefined,
		prefix: string,
	): TolgeeDictionary {
		const result: TolgeeDictionary = {};
		for (const [key, value] of Object.entries(pulled)) {
			const path = prefix ? `${prefix}.${key}` : key;
			if (typeof value === "string") {
				const keptValue = asString(local?.[key]) ?? "";
				const resolved = resolveLeaf(value, {
					locale: input.locale,
					kept: keptValue,
					reference: asString(reference?.[key]),
					pulledReference: asString(pulledReference?.[key]),
				});
				result[key] = resolved.value;
				if (resolved.reason) {
					kept.push({ path, reason: resolved.reason, pulled: value, kept: keptValue });
				}
				if (resolved.unescaped && resolved.value === unescapeLiterals(value)) {
					unescaped.push(path);
				}
				continue;
			}
			result[key] = walk(
				value,
				asDictionary(local?.[key]),
				asDictionary(reference?.[key]),
				asDictionary(pulledReference?.[key]),
				path,
			);
		}
		// Keys the platform does not have at all keep the repository's value.
		for (const [key, value] of Object.entries(local ?? {})) {
			if (!(key in result)) result[key] = value;
		}
		return result;
	}

	const dictionary = walk(
		withoutSchemaPointer(input.pulled),
		input.local && withoutSchemaPointer(input.local),
		input.reference && withoutSchemaPointer(input.reference),
		input.pulledReference && withoutSchemaPointer(input.pulledReference),
		"",
	);
	return { dictionary, kept, unescaped };
}

/** One line per reason for the job log, with the first few paths as examples. */
export function summarizeKept(kept: readonly KeptValue[], examples = 3): string[] {
	const byReason = new Map<KeptReason, KeptValue[]>();
	for (const entry of kept) {
		byReason.set(entry.reason, [...(byReason.get(entry.reason) ?? []), entry]);
	}
	return Array.from(byReason, ([reason, entries]) => {
		const sample = entries
			.slice(0, examples)
			.map((entry) => entry.path)
			.join(", ");
		return `${reason}: ${entries.length} (${sample}${entries.length > examples ? ", …" : ""})`;
	});
}

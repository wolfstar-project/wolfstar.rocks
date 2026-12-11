/**
 * How a moderation case is named. Its ID is a hash of eight characters whose
 * first one is a letter from `a` to `f`, so it never reads as a number; its
 * number is its position among the cases of the server, as the bot's `/case`
 * has always taken it. Both name the same case, and the ID is the canonical
 * one: it is what the API answers with and what the dashboard asks for.
 *
 * Ported from the bot's `projects/database/src/settings/cases/hash.ts`.
 */
export const CASE_HASH_PATTERN = /^[a-f][0-9a-f]{7}$/u;

/** The largest case number: the `id` column is an `int4`. */
export const MAXIMUM_CASE_NUMBER = 2_147_483_647;

export type CaseReference = { kind: "hash"; hash: string } | { kind: "number"; number: number };

export function isCaseHash(value: string): boolean {
	return CASE_HASH_PATTERN.test(value);
}

/** A reference is either a case's ID or its number, in any letter case; `null` when it is neither. */
export function parseCaseReference(value: string | null | undefined): CaseReference | null {
	const text = (value ?? "").trim().toLowerCase();
	if (isCaseHash(text)) {
		return { hash: text, kind: "hash" };
	}
	if (/^\d{1,10}$/u.test(text)) {
		const number = Number(text);
		if (number >= 1 && number <= MAXIMUM_CASE_NUMBER) {
			return { kind: "number", number };
		}
	}
	return null;
}

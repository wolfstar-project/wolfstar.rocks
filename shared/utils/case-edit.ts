/**
 * What the dashboard sends to change a case, and the limits it is held to.
 * They are the bot's (`MaximumCaseReasonLength`, `MaximumCaseStaffNoteLength` of
 * `lib/moderation/caseEdits.ts` and `parseCaseEditBody` of `lib/api/cases.ts`),
 * so a body the dashboard accepts is one the bot accepts.
 */

/** The most characters the reason of a case takes. */
export const MAXIMUM_CASE_REASON_LENGTH = 500;
/** The most characters the note of the moderators takes. */
export const MAXIMUM_CASE_STAFF_NOTE_LENGTH = 1000;
/** The most characters the duration takes when it is written, as `2h`. */
export const MAXIMUM_CASE_DURATION_LENGTH = 50;

/** What a request to edit a case gives. A key that is left out is not changed. */
export interface CaseEditData {
	/** `null` removes the reason. */
	reason?: string | null;
	/** What a moderator writes in `/case edit`, as `2h`, where `0` removes the duration. */
	duration?: string;
	/** `null` removes the note of the moderators. */
	staffNote?: string | null;
	/** Whether the member is told about the new reason or duration in a direct message. */
	notify: boolean;
}

/** What a request to archive a case gives. */
export interface CaseCloseData {
	/** Why the case is closed. */
	reason: string | null;
	/** Whether the member is told in a direct message. */
	notify: boolean;
}

export type CaseParseResult<T> =
	| { data: T; errors?: undefined }
	| { data?: undefined; errors: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads a text or `null`, where a text of blanks is `null` too.
 *
 * @returns `undefined` when it is neither, and what is wrong was added to `errors`.
 */
function readText(
	value: unknown,
	maximum: number,
	key: string,
	errors: string[],
): string | null | undefined {
	if (value === null) return null;
	if (typeof value !== "string") {
		errors.push(`${key}: Expected a text, or null to remove it.`);
		return undefined;
	}
	const text = value.trim();
	if (text.length > maximum) {
		errors.push(`${key}: Cannot be longer than ${maximum} characters.`);
		return undefined;
	}
	return text.length === 0 ? null : text;
}

function readNotify(body: Record<string, unknown>, errors: string[]): boolean {
	if (!("notify" in body)) return false;
	if (typeof body.notify === "boolean") return body.notify;
	errors.push("notify: Expected a boolean.");
	return false;
}

/** Reads the body of a request to edit a case. */
export function parseCaseEditData(body: unknown): CaseParseResult<CaseEditData> {
	if (!isRecord(body)) return { errors: ["body: Expected an object."] };

	const errors: string[] = [];
	const data: CaseEditData = { notify: false };

	if ("reason" in body) {
		const reason = readText(body.reason, MAXIMUM_CASE_REASON_LENGTH, "reason", errors);
		if (reason !== undefined) data.reason = reason;
	}
	if ("staffNote" in body) {
		const staffNote = readText(
			body.staffNote,
			MAXIMUM_CASE_STAFF_NOTE_LENGTH,
			"staffNote",
			errors,
		);
		if (staffNote !== undefined) data.staffNote = staffNote;
	}
	if ("duration" in body) {
		const { duration } = body;
		if (
			typeof duration !== "string" ||
			duration.trim().length === 0 ||
			duration.length > MAXIMUM_CASE_DURATION_LENGTH
		) {
			errors.push(
				`duration: Expected a text of 1 to ${MAXIMUM_CASE_DURATION_LENGTH} characters, such as "2h", or "0" to remove it.`,
			);
		} else {
			data.duration = duration.trim();
		}
	}
	data.notify = readNotify(body, errors);

	if (
		errors.length === 0 &&
		data.reason === undefined &&
		data.duration === undefined &&
		data.staffNote === undefined
	) {
		errors.push("body: Give at least one of reason, duration and staffNote.");
	}
	return errors.length === 0 ? { data } : { errors };
}

/** Reads the body of a request to archive a case, which may be empty. */
export function parseCaseCloseData(body: unknown): CaseParseResult<CaseCloseData> {
	if (body === null || body === undefined) return { data: { notify: false, reason: null } };
	if (!isRecord(body)) return { errors: ["body: Expected an object."] };

	const errors: string[] = [];
	const reason =
		"reason" in body
			? readText(body.reason, MAXIMUM_CASE_REASON_LENGTH, "reason", errors)
			: undefined;
	const notify = readNotify(body, errors);
	return errors.length === 0 ? { data: { notify, reason: reason ?? null } } : { errors };
}

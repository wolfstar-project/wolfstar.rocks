/**
 * What the dashboard sends to act on a report, and the limits it is held to.
 * They are the bot's (`ReportModerationVerbs` of `lib/moderation/reports/ids.ts`
 * and `parseReportActionBody` of `lib/api/reports.ts`), so a body the dashboard
 * accepts is one the bot accepts.
 */
import { MAXIMUM_CASE_STAFF_NOTE_LENGTH } from "./case-edit";

/** The actions a moderator takes on the reported member, in the order the bot lists them. */
export const REPORT_ACTIONS = [
	"warn",
	"timeout",
	"mute",
	"kick",
	"softban",
	"ban",
	"note",
] as const;
export type ReportAction = (typeof REPORT_ACTIONS)[number];

/** The actions whose case has a duration: a timeout lasts an hour when it is left empty. */
export const REPORT_ACTIONS_WITH_DURATION: ReadonlySet<ReportAction> = new Set([
	"timeout",
	"mute",
	"ban",
]);

/** The most characters the reason of an action on a report takes, as the reason of a report. */
export const MAXIMUM_REPORT_REASON_LENGTH = 500;
/** The most characters the duration takes when it is written, as `2h`. */
export const MAXIMUM_REPORT_DURATION_LENGTH = 32;

/** What a request to act on a report gives. */
export interface ReportActionData {
	action: ReportAction;
	/** As a moderator writes it, `2h`; empty for none. */
	duration: string;
	/** Empty to use the reason of the report. */
	reason: string;
	staffNote: string | null;
	/** Whether the member is told in a direct message. */
	notify: boolean;
	/** Whether the reported message is deleted too. */
	deleteMessage: boolean;
}

/** What a request to dismiss a report gives. */
export interface ReportDismissData {
	deleteMessage: boolean;
	/** Whether who made the report is blocked from making more. */
	blockReporter: boolean;
}

export type ReportParseResult<T> =
	| { data: T; errors?: undefined }
	| { data?: undefined; errors: Array<string> };

/** A body as it arrives, before any of its fields is read. */
interface RawReportBody {
	action?: unknown;
	duration?: unknown;
	reason?: unknown;
	staffNote?: unknown;
	notify?: unknown;
	deleteMessage?: unknown;
	blockReporter?: unknown;
}

function isRawBody(value: unknown): value is RawReportBody {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isReportAction(value: unknown): value is ReportAction {
	return typeof value === "string" && (REPORT_ACTIONS as ReadonlyArray<string>).includes(value);
}

/** Reads an optional text: missing, `null` or blank is empty. */
function readText(value: unknown, maximum: number, key: string, errors: Array<string>): string {
	if (value === undefined || value === null) {
		return "";
	}
	if (typeof value !== "string") {
		errors.push(`${key}: Expected a text.`);
		return "";
	}
	const text = value.trim();
	if (text.length > maximum) {
		errors.push(`${key}: Cannot be longer than ${maximum} characters.`);
		return "";
	}
	return text;
}

/** Reads an optional switch, `false` when it is missing. */
function readSwitch(value: unknown, key: string, errors: Array<string>): boolean {
	if (value === undefined) {
		return false;
	}
	if (typeof value === "boolean") {
		return value;
	}
	errors.push(`${key}: Expected true or false.`);
	return false;
}

/** Reads the body of a request to act on a report, one `key: message` for each problem. */
export function parseReportActionData(body: unknown): ReportParseResult<ReportActionData> {
	if (!isRawBody(body)) {
		return { errors: ["body: Expected an object."] };
	}

	const errors: Array<string> = [];
	if (!isReportAction(body.action)) {
		errors.push(`action: Expected one of ${REPORT_ACTIONS.join(", ")}.`);
	}
	const duration = readText(body.duration, MAXIMUM_REPORT_DURATION_LENGTH, "duration", errors);
	const reason = readText(body.reason, MAXIMUM_REPORT_REASON_LENGTH, "reason", errors);
	const staffNote = readText(body.staffNote, MAXIMUM_CASE_STAFF_NOTE_LENGTH, "staffNote", errors);
	const notify = readSwitch(body.notify, "notify", errors);
	const deleteMessage = readSwitch(body.deleteMessage, "deleteMessage", errors);

	if (errors.length > 0 || !isReportAction(body.action)) {
		return { errors };
	}
	return {
		data: {
			action: body.action,
			deleteMessage,
			duration,
			notify,
			reason,
			staffNote: staffNote || null,
		},
	};
}

/** Reads the body of a request to dismiss a report, which may be empty. */
export function parseReportDismissData(body: unknown): ReportParseResult<ReportDismissData> {
	if (body === null || body === undefined) {
		return { data: { blockReporter: false, deleteMessage: false } };
	}
	if (!isRawBody(body)) {
		return { errors: ["body: Expected an object."] };
	}

	const errors: Array<string> = [];
	const deleteMessage = readSwitch(body.deleteMessage, "deleteMessage", errors);
	const blockReporter = readSwitch(body.blockReporter, "blockReporter", errors);
	return errors.length === 0 ? { data: { blockReporter, deleteMessage } } : { errors };
}

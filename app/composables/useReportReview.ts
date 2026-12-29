import type { ReportReviewOutcome } from "#shared/types/report";
import type { ReportActionData, ReportDismissData } from "#shared/utils/report-review";
import type { MaybeRefOrGetter } from "vue";

/** What the routes answer with when they refuse to act on a report, in the `data.code` of the error. */
export type ReportReviewErrorCode =
	| "invalid"
	| "forbidden"
	| "notFound"
	| "closed"
	| "refused"
	| "unavailable"
	| "generic";

/** Why a request was refused. */
export interface ReportReviewFailure {
	code: ReportReviewErrorCode;
	errors: Array<string>;
}

export type ReportReviewResult =
	| { ok: true; value: ReportReviewOutcome }
	/** `errors` are the messages of a refused body, or the reason the bot gave for `refused`. */
	| { ok: false; code: ReportReviewErrorCode; errors: Array<string> };

const KNOWN_ERROR_CODES = new Set<string>([
	"invalid",
	"forbidden",
	"notFound",
	"closed",
	"refused",
	"unavailable",
]);

function readFailure(error: unknown): ReportReviewFailure {
	// The routes put their code in the `data` of the error they throw, which
	// ofetch exposes as the `data.data` of the `FetchError`.
	const data = (error as { data?: { data?: { code?: unknown; errors?: unknown } } } | null)?.data
		?.data;
	const code =
		typeof data?.code === "string" && KNOWN_ERROR_CODES.has(data.code)
			? (data.code as ReportReviewErrorCode)
			: "generic";
	const errors = Array.isArray(data?.errors)
		? data.errors.filter((line): line is string => typeof line === "string")
		: [];
	return { code, errors };
}

/**
 * The two things a moderator does to an open report from the dashboard: take
 * an action on the reported member, or dismiss it. Each goes through the bot's
 * API, so the case, the message of the report in Discord and the reporter's
 * direct message follow, and each reports whether it went through instead of
 * throwing.
 */
export function useReportReview({ guildId }: { guildId: MaybeRefOrGetter<string | undefined> }) {
	const pending = ref(false);

	async function run(
		reportId: string,
		verb: "action" | "dismiss",
		body: ReportActionData | ReportDismissData,
	): Promise<ReportReviewResult> {
		const guild = toValue(guildId);
		if (!guild) {
			return { code: "notFound", errors: [], ok: false };
		}
		pending.value = true;
		try {
			const value = await $fetch<ReportReviewOutcome>(
				`/api/guilds/${guild}/reports/${reportId}/${verb}`,
				{ body, method: "POST" },
			);
			return { ok: true, value };
		} catch (error) {
			return { ...readFailure(error), ok: false };
		} finally {
			pending.value = false;
		}
	}

	return {
		/** Takes an action on the reported member and closes the report. */
		act: (reportId: string, body: ReportActionData) => run(reportId, "action", body),
		/** Closes the report with no action. */
		dismiss: (reportId: string, body: ReportDismissData) => run(reportId, "dismiss", body),
		pending,
	};
}

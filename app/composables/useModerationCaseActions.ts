import type { ModerationCaseWriteOutcome } from "#shared/types/moderation-log";
import type { CaseCloseData, CaseEditData } from "#shared/utils/case-edit";
import type { MaybeRefOrGetter } from "vue";

/** What the routes answer with when they refuse a change of a case, in the `data.code` of the error. */
export type CaseActionErrorCode = "invalid" | "forbidden" | "notFound" | "unavailable" | "generic";

export type CaseActionResult<Value> =
	| { ok: true; value: Value }
	/** `errors` are the messages of a refused body (`key: message`), empty for the other codes. */
	| { ok: false; code: CaseActionErrorCode; errors: string[] };

const KNOWN_ERROR_CODES = new Set<string>(["invalid", "forbidden", "notFound", "unavailable"]);

function readFailure(error: unknown): { code: CaseActionErrorCode; errors: string[] } {
	// The routes put their code in the `data` of the error they throw, which
	// ofetch exposes as the `data.data` of the `FetchError`.
	const data = (error as { data?: { data?: { code?: unknown; errors?: unknown } } } | null)?.data
		?.data;
	const code =
		typeof data?.code === "string" && KNOWN_ERROR_CODES.has(data.code)
			? (data.code as CaseActionErrorCode)
			: "generic";
	const errors = Array.isArray(data?.errors)
		? data.errors.filter((line): line is string => typeof line === "string")
		: [];
	return { code, errors };
}

/**
 * The three things a moderator does to a case from the dashboard: edit it,
 * archive it and delete it. Each goes through the bot's API, so the moderation
 * log, the task of a timed case and the history of the case follow, and each
 * reports whether it went through instead of throwing.
 */
export function useModerationCaseActions({
	guildId,
	caseId,
}: {
	guildId: MaybeRefOrGetter<string | undefined>;
	caseId: MaybeRefOrGetter<number | null>;
}) {
	const pending = ref(false);

	async function run<Value>(
		request: (url: string) => Promise<Value>,
	): Promise<CaseActionResult<Value>> {
		const guild = toValue(guildId);
		const id = toValue(caseId);
		if (!guild || id === null) return { code: "notFound", errors: [], ok: false };
		pending.value = true;
		try {
			return { ok: true, value: await request(`/api/guilds/${guild}/cases/${id}`) };
		} catch (error) {
			return { ...readFailure(error), ok: false };
		} finally {
			pending.value = false;
		}
	}

	return {
		/** Archives the case: it stays in the list and its history, closed. */
		archive: (body: CaseCloseData) =>
			run((url) =>
				$fetch<ModerationCaseWriteOutcome>(`${url}/archive`, { body, method: "POST" }),
			),
		/** Deletes the case, for good. */
		remove: () => run((url) => $fetch<null>(url, { method: "DELETE" })),
		/** Edits the reason, the duration and the note of the moderators. */
		edit: (body: CaseEditData) =>
			run((url) => $fetch<ModerationCaseWriteOutcome>(url, { body, method: "PATCH" })),
		pending,
	};
}

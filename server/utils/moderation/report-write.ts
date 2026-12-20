import type { H3Event } from "nitro/h3";
import { compactSettingsChanges } from "#server/utils/audit/patch-to-changes";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { throwCaseBotRefusal } from "#server/utils/moderation/case-write";
import { guildAudit } from "#shared/audit/actions";
import { useLogger, withAuditMethods } from "evlog";
import { createError as createH3Error, getRouterParam } from "nuxt/server";

/**
 * What a route that acts on a report answers a refusal with, in the `data.code`
 * of the error, besides the codes of the case routes: `closed` when another
 * moderator closed the report first, `refused` with the reason the bot gave
 * when the action could not be taken (the report is open again then).
 */
type ReportWriteErrorCode = "closed" | "refused";

/** The number of the report of the path; anything else is a 404. */
export function readReportParam(event: H3Event): string {
	const report = getRouterParam(event, "report");
	if (report === undefined || !/^\d{1,20}$/u.test(report)) {
		throw createH3Error({
			data: { code: "notFound" },
			message: "Report not found",
			statusCode: 404,
			statusMessage: "Report not found",
		});
	}
	return report;
}

/** Answers a request whose body the validator refused, one message per field. */
export function throwInvalidReportBody(errors: ReadonlyArray<string>): never {
	throw createH3Error({
		data: { code: "invalid", errors },
		message: "Invalid report action",
		statusCode: 400,
		statusMessage: "Invalid report action",
	});
}

/**
 * Answers with what the bot refused: a 409 is a report already closed, a 422
 * an action the bot could not take, with its reason, and the rest is what the
 * case routes answer.
 */
export function throwReportBotRefusal(error: unknown): never {
	const { status, data } = (error ?? {}) as { status?: unknown; data?: unknown };
	if (status === 409) {
		throw createH3Error({
			data: { code: "closed" satisfies ReportWriteErrorCode },
			message: "The report is already closed",
			statusCode: 409,
			statusMessage: "The report is already closed",
		});
	}
	if (status === 422) {
		const reason = (data as { error?: unknown } | null)?.error;
		throw createH3Error({
			data: {
				code: "refused" satisfies ReportWriteErrorCode,
				errors: typeof reason === "string" ? [reason] : [],
			},
			message: "The bot could not take the action",
			statusCode: 422,
			statusMessage: "The bot could not take the action",
		});
	}
	return throwCaseBotRefusal(error);
}

/**
 * Records in the audit chain that a report was closed from the dashboard. A
 * report is a row of its own, so it is filed under `report.<number>`, as a case
 * is under `case.<number>`.
 */
export function auditReportClosed(
	event: H3Event,
	reportId: string,
	closed: { status: "Actioned" | "Dismissed"; action: string | null; caseId: number | null },
): void {
	const { guild, member } = useManagedGuild(event);
	const key = `report.${reportId}`;
	withAuditMethods(useLogger(event)).audit(
		guildAudit.SETTINGS_UPDATE({
			actor: { type: "user", id: member.user.id, displayName: member.user.username },
			changes: compactSettingsChanges(
				{ [key]: { action: null, caseId: null, status: "Open" } },
				{ [key]: closed },
			),
			outcome: "success",
			target: { type: "guild", id: guild.id },
		}),
	);
}

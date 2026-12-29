import type { db } from "#server/database/prisma";
import type { ReportEntry } from "#shared/types/report";
import type { ResultType } from "@prisma/orm-postgres/components/runtime";
import type { APIGuildMember } from "discord-api-types/v10";
import { withoutNulls } from "#server/database/settings/lists";
import { fallbackMember } from "#server/utils/audit/resolve-members";
import { timestampStringToUtcIso } from "#server/utils/timestamp-string";

export type ReportRow = ResultType<typeof db.orm.public.Report>;

/** Who filed a report, unless they filed it anonymously. */
function visibleReporterId(row: ReportRow): string | null {
	return row.anonymous ? null : String(row.reporterId);
}

/** The members of a page of reports that Discord is asked about: the visible reporters and the moderators. */
export function reportMemberIds(rows: ReadonlyArray<ReportRow>): Array<string> {
	const ids = rows.flatMap((row) => [
		visibleReporterId(row),
		row.moderatorId === null ? null : String(row.moderatorId),
	]);
	return [...new Set(ids.filter((id) => id !== null))];
}

/**
 * A `Report` row as the review queue shows it. The reporter comes from
 * `members`, read from Discord, and is left out of an anonymous report. So
 * does the moderator who closed it.
 */
export function mapReportRow(row: ReportRow, members: Map<string, APIGuildMember>): ReportEntry {
	const reporterId = visibleReporterId(row);
	const moderatorId = row.moderatorId === null ? null : String(row.moderatorId);
	return {
		id: String(row.id),
		targetId: String(row.targetId),
		targetTag: row.targetTag,
		reporterId,
		reporterMember:
			reporterId === null ? null : (members.get(reporterId) ?? fallbackMember(reporterId)),
		reason: row.reason,
		content: row.content,
		attachments: withoutNulls(row.attachments),
		channelId: row.channelId === null ? null : String(row.channelId),
		messageId: row.messageId === null ? null : String(row.messageId),
		status: row.status,
		action: row.action,
		caseId: row.caseId,
		createdAt: timestampStringToUtcIso(row.createdAt),
		closedAt: row.closedAt ? timestampStringToUtcIso(row.closedAt) : null,
		moderatorId,
		moderatorMember:
			moderatorId === null ? null : (members.get(moderatorId) ?? fallbackMember(moderatorId)),
	};
}

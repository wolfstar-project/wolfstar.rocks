import type { db } from "#server/database/prisma";
import type { ReportEntry } from "#shared/types/report";
import type { ResultType } from "@prisma/orm-postgres/components/runtime";
import type { APIGuildMember } from "discord-api-types/v10";
import { fallbackMember } from "#server/utils/audit/resolve-members";
import { timestampStringToUtcIso } from "#server/utils/timestamp-string";

type ReportRow = Omit<ResultType<typeof db.orm.public.Report>, "guild">;

/** The members of a page of reports that Discord is asked about: the moderators, and the reporters who are not anonymous. */
export function reportMemberIds(rows: ReadonlyArray<ReportRow>): Array<string> {
	const ids = rows.flatMap((row) => [
		...(row.anonymous ? [] : [String(row.reporterId)]),
		...(row.moderatorId === null ? [] : [String(row.moderatorId)]),
	]);
	return [...new Set(ids)];
}

function person(id: bigint, members: ReadonlyMap<string, APIGuildMember>) {
	const key = String(id);
	return { id: key, member: members.get(key) ?? fallbackMember(key) };
}

/**
 * A report row as the queue reads it. The reporter of an anonymous report is
 * left out whole, ID included: the bot promises the member nobody learns it.
 */
export function mapReportRow(
	row: ReportRow,
	members: ReadonlyMap<string, APIGuildMember>,
): ReportEntry {
	return {
		id: String(row.id),
		targetId: String(row.targetId),
		targetTag: row.targetTag,
		reason: row.reason,
		content: row.content,
		attachments: [...row.attachments],
		channelId: row.channelId === null ? null : String(row.channelId),
		messageId: row.messageId === null ? null : String(row.messageId),
		status: row.status,
		action: row.action,
		caseId: row.caseId,
		createdAt: timestampStringToUtcIso(row.createdAt),
		closedAt: row.closedAt ? timestampStringToUtcIso(row.closedAt) : null,
		reporter: row.anonymous
			? { kind: "anonymous" }
			: { kind: "member", ...person(row.reporterId, members) },
		moderator: row.moderatorId === null ? null : person(row.moderatorId, members),
	};
}

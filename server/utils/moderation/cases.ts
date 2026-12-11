import type { ModerationLogEntry } from "#shared/types/moderation-log";
import type { ModerationActionName } from "#shared/types/moderation-types";
import type { ResultType } from "@prisma/orm-postgres/components/runtime";
import type { APIGuildMember } from "discord-api-types/v10";
import { db } from "#server/database/prisma";
import { fallbackMember } from "#server/utils/audit/resolve-members";
import { timestampStringToUtcIso } from "#server/utils/timestamp-string";
import {
	decodeModerationRecord,
	MODERATION_TYPE_CODE,
	moderationCaseStatus,
} from "#shared/types/moderation-types";
import { parseModerationCaseExtra } from "#shared/utils/moderation-case";
import { and } from "@prisma/orm-postgres/orm-client";

export type ModerationRow = ResultType<typeof db.orm.public.ModerationAction>;
export type CaseDataRow = ResultType<typeof db.orm.public.ModerationCaseData>;

/**
 * A `ModerationAction` row as the dashboard shows it: its type and state are
 * decoded as the bot does, and the message the case is about comes from the
 * case's own data row.
 */
export function mapModerationRow(
	row: ModerationRow,
	memberMap: Map<string, APIGuildMember>,
	caseData: CaseDataRow | undefined,
): ModerationLogEntry {
	const targetId = String(row.targetId);
	const moderatorId = String(row.moderatorId);
	// `action` is only the closest action the table's enum has: a mute is stored
	// as `AddRole`, a voice kick as `Kick`. The case type is decoded as the bot does.
	const { type, metadata } = decodeModerationRecord(
		row.action as ModerationActionName,
		row.metadata,
	);
	const channelId = caseData?.channelId ?? null;
	const messageId = caseData?.messageId ?? null;

	return {
		caseNumber: row.id,
		guildId: String(row.guildId),
		id: row.hash,
		userId: targetId,
		targetMember: memberMap.get(targetId) ?? fallbackMember(targetId),
		moderatorId,
		moderatorMember: memberMap.get(moderatorId) ?? fallbackMember(moderatorId),
		typeCode: type === "Unknown" ? 0 : MODERATION_TYPE_CODE[type],
		typeName: type,
		reason: row.reason ?? null,
		referenceId: row.referenceId ?? null,
		duration: row.duration,
		metadata,
		status: moderationCaseStatus(type, metadata),
		extra: parseModerationCaseExtra(caseData?.extraData ?? null),
		message:
			channelId === null || messageId === null
				? null
				: { channelId: String(channelId), messageId: String(messageId) },
		createdAt: timestampStringToUtcIso(row.createdAt),
	};
}

/** What the cases on the page hold besides their rows, by case id. */
export async function fetchCasesData(guildId: string, caseIds: number[]) {
	if (caseIds.length === 0) return new Map<number, CaseDataRow>();
	const rows = await db.orm.public.ModerationCaseData.where((row) =>
		and(row.guildId.eq(BigInt(guildId)), row.caseId.in(caseIds)),
	).all();
	return new Map(rows.map((row) => [row.caseId, row]));
}

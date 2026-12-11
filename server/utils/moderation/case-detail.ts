import type {
	ModerationCaseChange,
	ModerationCaseDetail,
	ModerationCaseEditEntry,
	ModerationCaseProof,
} from "#shared/types/moderation-log";
import type { CaseReference } from "#shared/utils/case-reference";
import type { APIGuildMember, APIMessage } from "discord-api-types/v10";
import { db } from "#server/database/prisma";
import { resolveGuildMembers } from "#server/utils/audit/resolve-members";
import { fetchCasesData, mapModerationRow } from "#server/utils/moderation/cases";
import { useApi } from "#server/utils/shared";
import { timestampStringToUtcIso } from "#server/utils/timestamp-string";
import { MODERATION_CASE_CHANGE_FIELDS } from "#shared/types/moderation-log";
import { and } from "@prisma/orm-postgres/orm-client";

/** The most edits a case keeps, as the bot's `MaximumModerationCaseEdits`: nothing here is paged. */
const MAXIMUM_EDITS = 50;

/**
 * The changes column is written by the bot and not validated by the database,
 * so anything that is not a change as the bot writes it is dropped.
 */
function readChanges(value: unknown): ModerationCaseChange[] {
	if (!Array.isArray(value)) return [];
	return value.filter((change): change is ModerationCaseChange => {
		if (typeof change !== "object" || change === null) return false;
		const entry = change as Record<string, unknown>;
		return (
			(MODERATION_CASE_CHANGE_FIELDS as readonly unknown[]).includes(entry.field) &&
			(entry.before === null || typeof entry.before === "string") &&
			(entry.after === null || typeof entry.after === "string")
		);
	});
}

/**
 * What a reader below the moderator level sees of an edit: its changes
 * without the ones of the note, or `null` when the edit only touched the note
 * and so says nothing else. Moderators see every change.
 */
export function changesForReader(
	changes: ModerationCaseChange[],
	includeStaffNote: boolean,
): ModerationCaseChange[] | null {
	if (includeStaffNote) return changes;
	const visible = changes.filter((change) => change.field !== "staffNote");
	return visible.length === 0 && changes.length > 0 ? null : visible;
}

/** The note itself, for the moderators only. */
export function staffNoteForReader(
	staffNote: string | null | undefined,
	includeStaffNote: boolean,
): string | null {
	return includeStaffNote ? (staffNote ?? null) : null;
}

/**
 * Where the proof's file lives now. The link of a file Discord serves stops
 * working after a while, so it is read from the message the bot keeps it in
 * rather than stored: a message or a file that is gone leaves `url` empty.
 */
async function fetchProof(proof: ModerationCaseProof["message"]): Promise<ModerationCaseProof> {
	const message: APIMessage | null = await useApi()
		.channels.getMessage(proof.channelId, proof.messageId)
		.catch(() => null);
	const file = message?.attachments[0];
	return {
		contentType: file?.content_type ?? null,
		filename: file?.filename ?? null,
		message: proof,
		url: file?.url ?? null,
	};
}

/** The row of a case named by its ID or its number, only within its own guild. */
export function findCaseRow(guildId: string, reference: CaseReference) {
	return db.orm.public.ModerationAction.where((action) =>
		and(
			action.guildId.eq(BigInt(guildId)),
			reference.kind === "hash"
				? action.hash.eq(reference.hash)
				: action.id.eq(reference.number),
		),
	).first();
}

/**
 * Everything the case dialog shows: the case, the note only the moderators
 * read, the proof, why and when it was closed, and its history, the latest
 * edit first. `null` when the guild has no such case. The case is named by
 * its ID or by its number.
 *
 * Without `includeStaffNote` the note and every change of it are left out,
 * and an edit that only changed the note leaves the history altogether: the
 * history holds the text of the note before and after.
 */
export async function readCaseDetail(
	guildId: string,
	reference: CaseReference,
	options: { includeStaffNote: boolean },
): Promise<ModerationCaseDetail | null> {
	const row = await findCaseRow(guildId, reference);
	if (!row) return null;
	const caseId = row.id;

	const [caseData, editRows] = await Promise.all([
		fetchCasesData(guildId, [caseId]).then((data) => data.get(caseId)),
		db.orm.public.ModerationCaseEdit.where((edit) =>
			and(edit.guildId.eq(BigInt(guildId)), edit.caseId.eq(caseId)),
		)
			.orderBy([(edit) => edit.createdAt.desc(), (edit) => edit.id.desc()])
			.limit(MAXIMUM_EDITS)
			.all(),
	]);

	const memberIds = [
		String(row.targetId),
		String(row.moderatorId),
		...editRows.map((edit) => String(edit.moderatorId)),
	];
	const members: Map<string, APIGuildMember> = await resolveGuildMembers(guildId, memberIds);

	const entry = mapModerationRow(row, members, caseData);

	const edits: ModerationCaseEditEntry[] = editRows.flatMap((edit) => {
		const changes = changesForReader(readChanges(edit.changes), options.includeStaffNote);
		if (changes === null) return [];
		return [
			{
				changes,
				createdAt: timestampStringToUtcIso(edit.createdAt),
				id: String(edit.id),
				moderatorId: String(edit.moderatorId),
				moderatorMember: members.get(String(edit.moderatorId)) ?? null,
			},
		];
	});

	// The edit that closed the case says when and why; the latest one wins when
	// a case was closed more than once.
	const closing = edits.find((edit) => edit.changes.some((change) => change.field === "status"));
	// Only a case that is closed has a reason: reopening one leaves the old
	// reason in the history, but it is not the case's anymore.
	const closeReason =
		entry.status === "archived"
			? (edits
					.flatMap((edit) => edit.changes)
					.find((change) => change.field === "closeReason")?.after ?? null)
			: null;

	const proofMessage =
		caseData?.proofChannelId == null || caseData.proofMessageId == null
			? null
			: {
					channelId: String(caseData.proofChannelId),
					messageId: String(caseData.proofMessageId),
				};

	return {
		...entry,
		canEdit: options.includeStaffNote,
		closeReason,
		closedAt: entry.status === "archived" ? (closing?.createdAt ?? null) : null,
		edits,
		proof: proofMessage ? await fetchProof(proofMessage) : null,
		staffNote: staffNoteForReader(caseData?.staffNote, options.includeStaffNote),
	};
}

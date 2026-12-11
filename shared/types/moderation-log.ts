import type { APIGuildMember } from "discord-api-types/v10";
import type { ModerationCaseExtra, ModerationCaseMessage } from "../utils/moderation-case";
import type {
	ModerationCaseStatus,
	ModerationMetadata,
	ModerationTypeName,
} from "./moderation-types";

export interface ModerationLogEntry {
	/** The ID of the case, a hash such as `a1b2c3d4`: what the API and the dashboard name it by. */
	id: string;
	/** Its position among the cases of the server, the number `/case` takes. */
	caseNumber: number;
	guildId: string;
	userId: string | null;
	targetMember: APIGuildMember | null;
	moderatorId: string;
	moderatorMember: APIGuildMember | null;
	typeCode: number;
	typeName: ModerationTypeName | "Unknown";
	reason: string | null;
	referenceId: number | null;
	/** Seconds, `0` when the case is not temporary. */
	duration: number;
	metadata: ModerationMetadata;
	status: ModerationCaseStatus;
	/** What the case holds besides its row: the roles the member had, the role, the old nickname. */
	extra: ModerationCaseExtra | null;
	/** The message the case is about, when it is about one. */
	message: ModerationCaseMessage | null;
	createdAt: string | null;
}

/** What an edit of a case can change, as the bot's `ModerationCaseChangeFields` names them. */
export const MODERATION_CASE_CHANGE_FIELDS = [
	"reason",
	"duration",
	"staffNote",
	"proof",
	"status",
	"closeReason",
] as const;

export type ModerationCaseChangeField = (typeof MODERATION_CASE_CHANGE_FIELDS)[number];

/**
 * One thing an edit changed, as the bot wrote it: texts, so a duration is its
 * milliseconds and a proof the link of its message.
 */
export interface ModerationCaseChange {
	field: ModerationCaseChangeField;
	before: string | null;
	after: string | null;
}

/** One entry of the history of a case: who edited it, when, and what changed. */
export interface ModerationCaseEditEntry {
	id: string;
	moderatorId: string;
	moderatorMember: APIGuildMember | null;
	createdAt: string | null;
	changes: ModerationCaseChange[];
}

/** The file a moderator gave as the proof of a case, kept in a message of the moderation log. */
export interface ModerationCaseProof {
	/** The link Discord serves the file at, `null` when the message or the file is gone. */
	url: string | null;
	contentType: string | null;
	filename: string | null;
	message: ModerationCaseMessage;
}

/**
 * A case with everything the dialog shows: the note only the moderators read,
 * the proof, why and when it was closed, and its history, the latest first.
 */
export interface ModerationCaseDetail extends ModerationLogEntry {
	/** Whether the reader is at the moderator level, the one that may edit, archive and delete the case. */
	canEdit: boolean;
	staffNote: string | null;
	proof: ModerationCaseProof | null;
	/** When the case was closed from the dashboard or Discord, `null` while it is open or closed by itself. */
	closedAt: string | null;
	closeReason: string | null;
	edits: ModerationCaseEditEntry[];
}

/** What the bot answers a change of a case with: what changed, and what it could not carry out. */
export interface ModerationCaseWriteOutcome {
	changes: ModerationCaseChange[];
	warnings: string[];
}

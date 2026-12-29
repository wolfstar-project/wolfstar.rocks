import type { APIGuildMember } from "discord-api-types/v10";
import type { REPORT_KINDS, REPORT_STATUSES } from "../schemas/log-queries";

export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** What a report is about: a message it quotes, or a member alone. */
export type ReportKind = (typeof REPORT_KINDS)[number];

/** One member report in the review queue, as `GET /api/guilds/:guild/reports` sends it. */
export interface ReportEntry {
	/** The report number the bot shows, as a string: the column is a `BIGINT`. */
	id: string;
	targetId: string;
	/** The reported member's tag when the report was filed. */
	targetTag: string;
	/** Who filed it; `null` when the report is anonymous. */
	reporterId: string | null;
	/** The reporter as a member of the guild now; `null` when the report is anonymous. */
	reporterMember: APIGuildMember | null;
	reason: string;
	/** What the reported message said when it was reported; `null` for a report of a member. */
	content: string | null;
	/** The links to the attachments of the reported message. */
	attachments: string[];
	/** Where the reported message is, so the dashboard can link it. */
	channelId: string | null;
	messageId: string | null;
	status: ReportStatus;
	/** What the moderator did to close it, such as `ban` or `note`; `null` while it is open or when dismissed. */
	action: string | null;
	/** The moderation case the action opened, when it opened one. */
	caseId: number | null;
	createdAt: string;
	closedAt: string | null;
	/** The moderator who closed it; `null` while it is open. */
	moderatorId: string | null;
	/** The moderator as a member of the guild now; `null` while the report is open. */
	moderatorMember: APIGuildMember | null;
}

export interface ReportListResponse {
	entries: ReportEntry[];
	total: number;
}

/** What the bot answers an action on a report or its dismissal with. */
export interface ReportReviewOutcome {
	/** The number of the case the action opened, `null` for a dismissal. */
	caseId: number | null;
	/** What the bot could not carry out, such as a direct message that was not delivered. */
	warnings: string[];
}

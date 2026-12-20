import type { ReportStatus } from "#shared/types/report";
import type { LogsPillTone } from "~/components/guild/logs/Pill.vue";

/** The pill each status of a report is drawn with: open waits, actioned is done. */
export const REPORT_STATUS_TONES = {
	Actioned: "success",
	Dismissed: "neutral",
	Open: "warning",
} as const satisfies Record<ReportStatus, LogsPillTone>;

/** The label of each status of a report, in the queue's filters and its rows. */
export const REPORT_STATUS_LABEL_KEYS = {
	Actioned: "guild_settings.reports.queue.status.actioned",
	Dismissed: "guild_settings.reports.queue.status.dismissed",
	Open: "guild_settings.reports.queue.status.open",
} as const satisfies Record<ReportStatus, string>;

/** Where the reported message is in Discord, or `null` for a report of a member. */
export function reportMessageUrl(
	guildId: string,
	report: { channelId: string | null; messageId: string | null },
): string | null {
	return report.channelId !== null && report.messageId !== null
		? `https://discord.com/channels/${guildId}/${report.channelId}/${report.messageId}`
		: null;
}

/**
 * The reported member's name as a handle. The bot files the tag with its `@`
 * already, and older reports carry a `#1234` discriminator, so the prefix is
 * stripped before it is added once.
 */
export function reportTargetName(tag: string): string {
	return `@${tag.replace(/^@+/, "")}`;
}

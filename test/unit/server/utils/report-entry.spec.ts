import type { ReportRow } from "#server/utils/moderation/reports";
import type { APIGuildMember } from "discord-api-types/v10";
import { mapReportRow } from "#server/utils/moderation/reports";
import { describe, expect, it, vi } from "vitest";

vi.mock("#server/utils/discord", () => ({ getMember: vi.fn() }));

const REPORTER_ID = "523456789012345678";

function row(anonymous: boolean): ReportRow {
	return {
		action: null,
		anonymous,
		attachments: [],
		caseId: null,
		channelId: null,
		closedAt: null,
		content: null,
		createdAt: "2026-10-14 12:32:00.000",
		guildId: BigInt("123456789012345678"),
		id: 412n,
		messageId: null,
		moderatorId: null,
		reason: "spam",
		reporterId: BigInt(REPORTER_ID),
		status: "Open",
		targetId: BigInt("223456789012345678"),
		targetTag: "loud-user",
	} as ReportRow;
}

const reporter = {
	user: {
		avatar: null,
		discriminator: "0",
		global_name: "Helpful",
		id: REPORTER_ID,
		username: "helpful",
	},
} as APIGuildMember;

describe("mapReportRow", () => {
	it("names who filed a report that is not anonymous", () => {
		const entry = mapReportRow(row(false), new Map([[REPORTER_ID, reporter]]));

		expect(entry.reporterId).toBe(REPORTER_ID);
		expect(entry.reporterMember).toBe(reporter);
	});

	it("keeps a reporter who left the guild, as an unknown member with their ID", () => {
		const entry = mapReportRow(row(false), new Map());

		expect(entry.reporterId).toBe(REPORTER_ID);
		expect(entry.reporterMember?.user.id).toBe(REPORTER_ID);
		expect(entry.reporterMember?.user.username).toBe("Unknown User");
	});

	it("never sends who filed an anonymous report, even when the member is known", () => {
		const entry = mapReportRow(row(true), new Map([[REPORTER_ID, reporter]]));

		expect(entry.reporterId).toBeNull();
		expect(entry.reporterMember).toBeNull();
		expect(JSON.stringify(entry)).not.toContain(REPORTER_ID);
	});
});

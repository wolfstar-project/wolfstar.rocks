import type { ReportRow } from "#server/utils/moderation/reports";
import type { APIGuildMember } from "discord-api-types/v10";
import { mapReportRow, reportMemberIds } from "#server/utils/moderation/reports";
import { describe, expect, it, vi } from "vitest";

vi.mock("#server/utils/discord", () => ({ getMember: vi.fn() }));

const REPORTER_ID = "523456789012345678";

function row(anonymous: boolean, overrides: Partial<ReportRow> = {}): ReportRow {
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
		...overrides,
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

const MODERATOR_ID = "605162125027049472";

describe("mapReportRow, closed report", () => {
	it("names the moderator who closed a report, or keeps their ID when they left", () => {
		const closed = row(false, { moderatorId: BigInt(MODERATOR_ID), status: "Dismissed" });
		const entry = mapReportRow(closed, new Map());

		expect(entry.moderatorId).toBe(MODERATOR_ID);
		expect(entry.moderatorMember?.user.id).toBe(MODERATOR_ID);
	});

	it("names no moderator while the report is open", () => {
		const entry = mapReportRow(row(false), new Map());

		expect(entry.moderatorId).toBeNull();
		expect(entry.moderatorMember).toBeNull();
	});
});

describe("reportMemberIds", () => {
	it("asks Discord for the moderators and the reporters who are not anonymous, once each", () => {
		const ids = reportMemberIds([
			row(false, { moderatorId: 5n }),
			row(true, { reporterId: 7n }),
			row(false, { moderatorId: 5n, reporterId: 8n }),
		]);

		expect(ids).toEqual([REPORTER_ID, "5", "8"]);
	});
});

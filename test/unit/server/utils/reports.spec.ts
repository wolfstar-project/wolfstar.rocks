import type { APIGuildMember, GuildMemberFlags } from "discord-api-types/v10";
import { mapReportRow, reportMemberIds } from "#server/utils/reports";
import { asTimestampString } from "#server/utils/timestamp-string";
import { describe, expect, it } from "vitest";

function row(overrides: Partial<Parameters<typeof mapReportRow>[0]> = {}) {
	return {
		action: null,
		anonymous: false,
		attachments: [],
		caseId: null,
		channelId: null,
		closedAt: null,
		content: null,
		createdAt: asTimestampString("2026-12-09 12:32:00.000"),
		guildId: 1n,
		id: 6n,
		messageId: null,
		moderatorId: null,
		reason: "spam",
		reporterId: 300_000_000_000_000_001n,
		status: "Open" as const,
		targetId: 423_739_532_454_658_061n,
		targetTag: "@reddosofantosmo",
		...overrides,
	};
}

function member(id: string, username: string): APIGuildMember {
	return {
		deaf: false,
		flags: 0 as GuildMemberFlags,
		joined_at: "",
		mute: false,
		roles: [],
		user: { avatar: null, discriminator: "0", global_name: null, id, username },
	};
}

describe("mapReportRow", () => {
	it("names the reporter of a report that is not anonymous", () => {
		const members = new Map([["300000000000000001", member("300000000000000001", "flamey")]]);
		expect(mapReportRow(row(), members).reporter).toMatchObject({
			id: "300000000000000001",
			kind: "member",
			member: { user: { username: "flamey" } },
		});
	});

	// The reporter of an anonymous report must never leave the server, not even as an ID.
	it("sends nothing about the reporter of an anonymous report", () => {
		const entry = mapReportRow(row({ anonymous: true }), new Map());
		expect(entry.reporter).toEqual({ kind: "anonymous" });
		expect(JSON.stringify(entry)).not.toContain("300000000000000001");
	});

	it("names the moderator who closed the report, or a placeholder when Discord has none", () => {
		const closed = mapReportRow(
			row({
				closedAt: asTimestampString("2026-12-09 13:00:00.000"),
				moderatorId: 605_162_125_027_049_472n,
				status: "Dismissed",
			}),
			new Map(),
		);
		expect(closed.moderator).toMatchObject({
			id: "605162125027049472",
			member: { user: { id: "605162125027049472" } },
		});
		expect(mapReportRow(row(), new Map()).moderator).toBeNull();
	});
});

describe("reportMemberIds", () => {
	it("asks Discord for the moderators and the reporters who are not anonymous, once each", () => {
		expect(
			reportMemberIds([
				row({ moderatorId: 5n }),
				row({ anonymous: true, reporterId: 7n }),
				row({ moderatorId: 5n, reporterId: 8n }),
			]),
		).toEqual(["300000000000000001", "5", "8"]);
	});
});

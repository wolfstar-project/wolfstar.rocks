import { logSettingSection, parseGuildErrorLog, permissionName } from "#shared/utils/guild-errors";
import { describe, expect, it } from "vitest";

const logEntry = {
	id: "0123456789abcdef",
	source: { _tag: "Log", key: "logsMemberAdd" },
	cause: { _tag: "MissingPermissions", permissions: ["SendMessages", "EmbedLinks"] },
	channelId: "254360814063058944",
	count: 3,
	firstAt: "2026-12-10T08:00:00.000Z",
	lastAt: "2026-12-14T09:30:00.000Z",
};

describe("parseGuildErrorLog", () => {
	it("reads the entries the bot answers with", () => {
		expect(parseGuildErrorLog({ entries: [logEntry], total: 1 })).toStrictEqual({
			entries: [logEntry],
		});
	});

	it("leaves out an entry of a kind it does not know, and keeps the others", () => {
		const unknown = { ...logEntry, id: "fedcba9876543210", cause: { _tag: "RoleTooHigh" } };
		expect(parseGuildErrorLog({ entries: [unknown, logEntry] }).entries).toStrictEqual([
			logEntry,
		]);
	});

	it("reads an answer that is no log as an empty one", () => {
		expect(parseGuildErrorLog(null)).toStrictEqual({ entries: [] });
		expect(parseGuildErrorLog({ entries: "nope" })).toStrictEqual({ entries: [] });
	});
});

describe("permissionName", () => {
	it("writes a permission as Discord names it", () => {
		expect(permissionName("ManageRoles")).toBe("Manage Roles");
		expect(permissionName("ModerateMembers")).toBe("Timeout Members");
		expect(permissionName("SendMessagesInThreads")).toBe("Send Messages in Threads");
	});
});

describe("logSettingSection", () => {
	it("sends each log to the section that holds its channel", () => {
		expect(logSettingSection("logsMemberAdd")).toBe("channels");
		expect(logSettingSection("moderationChannel")).toBe("moderation");
		expect(logSettingSection("honeypotLogChannel")).toBe("honeypot");
	});
});

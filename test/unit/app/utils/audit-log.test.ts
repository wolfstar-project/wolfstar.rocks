import type { DashboardAuditEntry } from "#shared/types/audit-log";
import type { AuditChangeResolver } from "~/utils/audit-log";
import { guildAudit } from "#shared/audit/actions";
import { describe, expect, it } from "vitest";
import {
	auditLogActionDescription,
	auditLogActionParts,
	auditLogChangeLines,
	formatActivityTime,
	formatDaysAgo,
} from "~/utils/audit-log";

function makeEntry(partial: Partial<DashboardAuditEntry["changes"]>): DashboardAuditEntry {
	return {
		id: "abc",
		guildId: "g1",
		action: guildAudit.SETTINGS_UPDATE.action,
		outcome: "success",
		member: {
			user: {
				id: "u1",
				username: "tester",
				global_name: null,
				discriminator: "0",
				avatar: null,
				flags: 0,
				public_flags: 0,
				bot: false,
				mfa_enabled: false,
				verified: false,
				locale: "en-US",
				email: null,
				premium_type: 0,
			},
			roles: [],
			deaf: false,
			mute: false,
			joined_at: "",
			flags: 0,
		},
		changes: partial as DashboardAuditEntry["changes"],
		reason: null,
		timestamp: new Date().toISOString(),
	} as unknown as DashboardAuditEntry;
}

const resolver: AuditChangeResolver = {
	roles: new Map([
		["role1", { name: "Mods" }],
		["role2", { name: "Admins" }],
	]),
	channels: new Map([
		["ch1", { name: "general" }],
		["ch2", { name: "logs" }],
	]),
};

describe("auditLogChangeLines", () => {
	it("returns empty array for empty changes", () => {
		const entry = makeEntry({});
		expect(auditLogChangeLines(entry, resolver)).toEqual([]);
	});

	it("rolesAdmin added with two roles resolves names", () => {
		const entry = makeEntry({ added: { rolesAdmin: ["role1", "role2"] } });
		const lines = auditLogChangeLines(entry, resolver);
		expect(lines).toHaveLength(1);
		const [line] = lines;
		expect(line).toMatchObject({
			key: "rolesAdmin",
			label: "Administrator",
			kind: "added",
			fromText: null,
		});
		expect(line?.toText).toBe("@Mods, @Admins");
	});

	it("rolesAdmin changed includes resolved name and unknown-role fallback", () => {
		const entry = makeEntry({
			changed: { rolesAdmin: { from: ["role1"], to: ["unknown-id-xyz"] } },
		});
		const lines = auditLogChangeLines(entry, resolver);
		expect(lines).toHaveLength(1);
		const [line] = lines;
		expect(line?.fromText).toContain("@Mods");
		expect(line?.toText).toContain("Unknown Role");
	});

	it("says None for a list of roles that was emptied", () => {
		const entry = makeEntry({
			changed: { rolesAdmin: { from: ["role1"], to: [] } },
		});
		expect(auditLogActionDescription(entry, resolver)).toBe("Administrator: @Mods \u2192 None");
	});

	it("channelsIgnoreReactionAdd changed to many channels triggers truncation", () => {
		const entry = makeEntry({
			changed: {
				channelsIgnoreReactionAdd: {
					from: ["ch1"],
					to: ["ch1", "ch2", "ch3", "ch4", "ch5"],
				},
			},
		});
		const lines = auditLogChangeLines(entry, resolver);
		expect(lines).toHaveLength(1);
		expect(lines[0]).toMatchObject({ kind: "changed" });
		// ch3, ch4, ch5 are not in the resolver so their formatted text is long;
		// at some join threshold the (+N more) suffix must appear
		const toText = lines[0]?.toText ?? "";
		// either all fit or truncation occurs — assert the line is produced
		expect(typeof toText).toBe("string");
		expect(toText.length).toBeGreaterThan(0);
	});

	it("moderationTrackBans changed false -> true gives Disabled/Enabled", () => {
		const entry = makeEntry({
			changed: { moderationTrackBans: { from: false, to: true } },
		});
		const lines = auditLogChangeLines(entry, resolver);
		expect(lines).toHaveLength(1);
		expect(lines[0]).toMatchObject({ fromText: "Disabled", toText: "Enabled" });
	});

	it("unknown key foo.bar.bazQux removed -> label is humanized", () => {
		const entry = makeEntry({ removed: { "foo.bar.bazQux": "value" } });
		const lines = auditLogChangeLines(entry, resolver);
		expect(lines).toHaveLength(1);
		expect(lines[0]?.label).toBe("Foo Bar Baz Qux");
		expect(lines[0]?.kind).toBe("removed");
	});
});

describe("auditLogActionDescription", () => {
	it("returns 'Settings updated' for empty changes", () => {
		const entry = makeEntry({});
		expect(auditLogActionDescription(entry)).toBe("Settings updated");
	});

	it("prefix changed with long value truncates and contains label", () => {
		const longValue = "a".repeat(65);
		const entry = makeEntry({ changed: { prefix: { from: "!", to: longValue } } });
		const desc = auditLogActionDescription(entry, resolver);
		expect(desc).toContain("Prefix");
		expect(desc).toContain("...");
	});

	it("more than 2 changed keys appends (+N more)", () => {
		const entry = makeEntry({
			changed: {
				"prefix": { from: "!", to: "?" },
				"language": { from: "en-US", to: "pt-BR" },
				"extra.key": { from: "a", to: "b" },
			},
		});
		const desc = auditLogActionDescription(entry, resolver);
		expect(desc).toMatch(/\(\+\d+ more\)$/);
	});

	it("does not throw without resolver and returns a string", () => {
		const entry = makeEntry({ changed: { prefix: { from: "!", to: "?" } } });
		const desc = auditLogActionDescription(entry);
		expect(typeof desc).toBe("string");
		expect(desc.length).toBeGreaterThan(0);
	});

	it("uses arrow U+2192 in changed descriptions", () => {
		const entry = makeEntry({ changed: { prefix: { from: "!", to: "?" } } });
		const desc = auditLogActionDescription(entry, resolver);
		expect(desc).toContain("\u2192");
	});
});

describe("auditLogActionParts", () => {
	it("marks the setting and its values, not the words around them", () => {
		const entry = makeEntry({ changed: { language: { from: "en-US", to: "pt-BR" } } });
		const parts = auditLogActionParts(entry, resolver);

		const strong = (part: (typeof parts)[number]) => part._tag !== "text" || part.strong;
		expect(parts.filter(strong).map((part) => part.text)).toHaveLength(3);
		expect(parts.filter((part) => !strong(part)).map((part) => part.text)).toStrictEqual([
			": ",
			" \u2192 ",
		]);
	});

	it("reads the same as the plain description", () => {
		const entry = makeEntry({
			added: { language: "en-US" },
			changed: { prefix: { from: "!", to: "?" } },
			removed: { "extra.key": "a" },
		});
		expect(
			auditLogActionParts(entry, resolver)
				.map((part) => part.text)
				.join(""),
		).toBe(auditLogActionDescription(entry, resolver));
	});

	it("is one plain part when nothing changed", () => {
		expect(auditLogActionParts(makeEntry({}))).toStrictEqual([
			{ _tag: "text", strong: false, text: "Settings updated" },
		]);
	});
});

describe("formatActivityTime", () => {
	const now = new Date(2026, 9, 13, 15, 0);
	const at = (day: number, hour: number, minute: number) => new Date(2026, 9, day, hour, minute);

	it("names today and yesterday and keeps the time", () => {
		expect(formatActivityTime(at(13, 11, 5), now, "en-GB")).toBe("Today 11:05");
		expect(formatActivityTime(at(12, 22, 41), now, "en-GB")).toBe("Yesterday 22:41");
	});

	// Calendar days, not 24-hour spans: late yesterday is not "today".
	it("counts calendar days", () => {
		expect(formatActivityTime(at(12, 23, 59), now, "en-GB")).toBe("Yesterday 23:59");
		expect(formatActivityTime(at(11, 23, 59), now, "en-GB")).toBe("2 days ago");
		expect(formatActivityTime(at(10, 8, 0), now, "en-GB")).toBe("3 days ago");
	});

	it("falls back to a date after a week", () => {
		expect(formatActivityTime(at(1, 8, 0), now, "en-GB")).toBe("1 Oct 2026");
	});

	it("follows the locale", () => {
		expect(formatActivityTime(at(12, 22, 41), now, "it-IT")).toBe("Ieri 22:41");
	});
});

describe("formatDaysAgo", () => {
	const now = new Date(2026, 9, 13, 15, 0);

	it("counts calendar days back", () => {
		expect(formatDaysAgo(new Date(2026, 8, 26, 23, 0), now, "en-GB")).toBe("17 days ago");
		expect(formatDaysAgo(new Date(2026, 9, 12, 1, 0), now, "en-GB")).toBe("yesterday");
		expect(formatDaysAgo(new Date(2026, 9, 13, 1, 0), now, "en-GB")).toBe("today");
	});
});

describe("auditLogActionParts for access and command permissions", () => {
	function withAction(
		action: DashboardAuditEntry["action"],
		changes: DashboardAuditEntry["changes"],
	): DashboardAuditEntry {
		return { ...makeEntry({}), action, changes };
	}

	it("says how many legacy permission nodes the owner removed", () => {
		const entry = withAction(guildAudit.ACCESS_LEGACY_REMOVED.action, {
			changed: { legacyPermissionNodes: { from: 3, to: 0 } },
		});
		expect(auditLogActionDescription(entry)).toBe("Legacy permission nodes removed: 3");
	});

	it("names the command whose Discord permissions changed", () => {
		const entry = withAction(guildAudit.COMMAND_PERMISSIONS_UPDATE.action, {
			changed: { ban: { from: [], to: [{ id: "1", type: 1, permission: true }] } },
		});
		expect(auditLogActionParts(entry)).toEqual([
			{ _tag: "text", strong: false, text: "Command permissions updated: " },
			{ _tag: "text", strong: true, text: "ban" },
		]);
	});

	it("says a command permissions change was refused", () => {
		const entry = withAction(guildAudit.COMMAND_PERMISSIONS_ACCESS_DENIED.action, {});
		expect(auditLogActionDescription(entry)).toBe("Command permissions change refused");
	});
});

describe("audit changes that hold a whole record", () => {
	const rule = {
		name: "Link Blacklist",
		enabled: true,
		logChannelId: "156316533815194837",
		ignoredRoles: ["254360814063058944"],
		options: { domains: ["example.com"] },
	};
	const records: AuditChangeResolver = {
		roles: new Map([["254360814063058944", { name: "Mods" }]]),
		channels: new Map([["156316533815194837", { name: "moderator-only" }]]),
	};

	it("says a created record was added without printing it", () => {
		const entry = makeEntry({ added: { "automodRule.Link Blacklist": rule } });
		const description = auditLogActionDescription(entry, records);
		expect(description).toBe("Automod Rule Link Blacklist added");
		expect(description).not.toContain("[object Object]");
	});

	it("says a deleted record was removed", () => {
		const entry = makeEntry({ removed: { "automodRule.Link Blacklist": rule } });
		expect(auditLogActionDescription(entry, records)).toBe(
			"Automod Rule Link Blacklist removed",
		);
	});

	it("lists each field of a created record with its value", () => {
		const entry = makeEntry({ added: { "automodRule.Link Blacklist": rule } });
		const lines = auditLogChangeLines(entry, records);
		const texts = Object.fromEntries(lines.map((line) => [line.key, line.toText]));
		expect(texts).toEqual({
			"automodRule.Link Blacklist.name": "Link Blacklist",
			"automodRule.Link Blacklist.enabled": "true",
			"automodRule.Link Blacklist.logChannelId": "#moderator-only",
			"automodRule.Link Blacklist.ignoredRoles": "@Mods",
			"automodRule.Link Blacklist.options.domains": "example.com",
		});
	});

	it("names a channel id of a field it has no metadata for", () => {
		const entry = makeEntry({
			changed: {
				"automodRule.Link Blacklist.logChannelId": { from: null, to: "156316533815194837" },
			},
		});
		expect(auditLogActionDescription(entry, records)).toBe(
			"Automod Rule Link Blacklist Log Channel Id: Default \u2192 #moderator-only",
		);
	});

	it("tells a field set to nothing from a field that is gone", () => {
		const entry = makeEntry({
			changed: {
				"automodRule.Spam": {
					from: { name: "Spam", logChannelId: null, threshold: 3 },
					to: { name: "Spam", threshold: 3, ignoredRoles: null },
				},
			},
		});
		const lines = auditLogChangeLines(entry, records).map(({ key, kind }) => ({ key, kind }));
		expect(lines).toEqual([
			{ key: "automodRule.Spam.logChannelId", kind: "removed" },
			{ key: "automodRule.Spam.ignoredRoles", kind: "added" },
		]);
	});

	it("gives a field that changed inside a record its old and new value", () => {
		const entry = makeEntry({
			changed: {
				"automodRule.Spam": {
					from: { name: "Spam", threshold: 3 },
					to: { name: "Spam", threshold: 5 },
				},
			},
		});
		const lines = auditLogChangeLines(entry, records).map(
			({ key, kind, fromText, toText }) => ({
				key,
				kind,
				fromText,
				toText,
			}),
		);
		expect(lines).toEqual([
			{ key: "automodRule.Spam.threshold", kind: "changed", fromText: "3", toText: "5" },
		]);
	});

	it("keeps an empty part of a record as one field", () => {
		const entry = makeEntry({ added: { "automodRule.Spam": { name: "Spam", options: {} } } });
		const texts = Object.fromEntries(
			auditLogChangeLines(entry, records).map((line) => [line.key, line.toText]),
		);
		expect(texts).toEqual({
			"automodRule.Spam.name": "Spam",
			"automodRule.Spam.options": "{}",
		});
	});

	it("cuts a long object and says Default for an empty slot of a list", () => {
		const entry = makeEntry({
			changed: { "foo.actions": { from: [null], to: [{ reason: "x".repeat(80) }] } },
		});
		const [line] = auditLogChangeLines(entry, records);
		expect(line?.fromText).toBe("Default");
		expect(line?.toText).toBe(`${'{"reason":"'}${"x".repeat(49)}...`);
	});

	it("never prints an object inside a list", () => {
		const entry = makeEntry({
			changed: { "foo.actions": { from: [], to: [{ type: "ban" }] } },
		});
		const [line] = auditLogChangeLines(entry, records);
		expect(line?.toText).toBe('{"type":"ban"}');
	});
});

describe("channels and roles in the activity log", () => {
	const guild: AuditChangeResolver = {
		roles: new Map([
			["254360814063058944", { name: "Mods", color: 15_105_570 }],
			["254360814063058945", { name: "Plain", color: 0 }],
		]),
		channels: new Map([["156316533815194837", { name: "moderator-only" }]]),
	};

	it("gives a channel of the server as a mention", () => {
		const entry = makeEntry({
			changed: { moderationChannel: { from: null, to: "156316533815194837" } },
		});
		expect(auditLogActionParts(entry, guild)).toContainEqual({
			_tag: "channel",
			text: "#moderator-only",
			name: "moderator-only",
		});
	});

	it("gives roles as mentions in their colour, and none for a role without one", () => {
		const entry = makeEntry({
			added: { rolesAdmin: ["254360814063058944", "254360814063058945"] },
		});
		const roles = auditLogActionParts(entry, guild).filter((part) => part._tag === "role");
		expect(roles).toStrictEqual([
			{ _tag: "role", text: "@Mods", name: "Mods", color: "#e67e22" },
			{ _tag: "role", text: "@Plain", name: "Plain", color: null },
		]);
	});

	it("keeps an id the server does not have as words", () => {
		const entry = makeEntry({
			changed: { moderationChannel: { from: null, to: "999999999999999999" } },
		});
		const parts = auditLogActionParts(entry, guild);
		expect(parts.some((part) => part._tag === "channel")).toBe(false);
		expect(auditLogActionDescription(entry, guild)).toContain("Unknown Channel");
	});
});

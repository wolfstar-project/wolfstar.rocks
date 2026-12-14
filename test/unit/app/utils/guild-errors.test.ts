import type { GuildError } from "#shared/utils/guild-errors";
import type { GuildErrorText } from "~/utils/guild-errors";
import { describe, expect, it } from "vitest";
import { describeGuildError } from "~/utils/guild-errors";

// The key and its parameters stand in for the translation, so each case reads
// which sentence was chosen and what it was given.
const text: GuildErrorText = {
	channel: (id) => (id === "254360814063058944" ? "logs" : null),
	has: (key) => key.endsWith("moderationEndMute"),
	list: (items) => items.join(" + "),
	setting: (key) => `<${key}>`,
	ts: (key, params) =>
		params === undefined
			? key.replace("guild_settings.errors.", "")
			: `${key.replace("guild_settings.errors.", "")} ${JSON.stringify(params)}`,
};

function entry(overrides: Partial<GuildError>): GuildError {
	return {
		cause: { _tag: "ChannelDeleted" },
		channelId: "254360814063058944",
		count: 1,
		firstAt: "2026-12-14T09:00:00.000Z",
		id: "0123456789abcdef",
		lastAt: "2026-12-14T09:00:00.000Z",
		source: { _tag: "Log", key: "logsMemberAdd" },
		...overrides,
	};
}

describe("describeGuildError", () => {
	it("names the missing permissions and the channel, with no section to open", () => {
		const words = describeGuildError(
			entry({
				cause: { _tag: "MissingPermissions", permissions: ["SendMessages", "EmbedLinks"] },
			}),
			text,
		);
		expect(words).toStrictEqual({
			fix: 'fix.permissions_channel {"channel":"#logs","permissions":"Send Messages + Embed Links"}',
			reason: 'cause.permissions_channel {"channel":"#logs","permissions":"Send Messages + Embed Links"}',
			section: null,
			title: 'source.log {"setting":"<logsMemberAdd>"}',
		});
	});

	it("opens the section of the setting a deleted channel was cleared from", () => {
		const words = describeGuildError(
			entry({ channelId: "1", source: { _tag: "Log", key: "moderationChannel" } }),
			text,
		);
		expect(words.section).toBe("moderation");
		expect(words.fix).toBe("fix.channel_deleted");
	});

	it("asks for the permissions in the server when the undo of a case has no channel", () => {
		const words = describeGuildError(
			entry({
				cause: { _tag: "MissingPermissions", permissions: ["ManageRoles"] },
				channelId: null,
				source: { _tag: "ModerationUndo", task: "moderationEndMute", caseId: 12 },
			}),
			text,
		);
		expect(words.title).toBe('source.undo.moderationEndMute {"case":12}');
		expect(words.fix).toBe('fix.permissions_server {"permissions":"Manage Roles"}');
	});

	it("names a task it has no sentence for by its case", () => {
		const words = describeGuildError(
			entry({
				source: { _tag: "ModerationUndo", task: "moderationEndSomethingNew", caseId: 3 },
			}),
			text,
		);
		expect(words.title).toBe('source.undo_other {"case":3}');
	});

	it("names the rule whose log failed and opens the auto-moderation", () => {
		const words = describeGuildError(
			entry({
				source: { _tag: "AutoModerationRuleLog", ruleId: "rule-1", ruleName: "No invites" },
			}),
			text,
		);
		expect(words.title).toBe('source.rule_log {"rule":"No invites"}');
		expect(words.section).toBe("automod");
	});

	it("gives the fix of the code Discord refused with", () => {
		const refused = (code: number) =>
			describeGuildError(entry({ cause: { _tag: "DiscordRefused", code } }), text);
		expect(refused(50_001).fix).toBe('fix.refused_access {"channel":"#logs"}');
		expect(refused(10_007).fix).toBe("fix.refused_member");
		expect(refused(40_000).fix).toBe("fix.refused_other");
		expect(refused(10_003).section).toBe("channels");
		expect(refused(50_013).section).toBeNull();
	});
});

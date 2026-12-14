import type { GuildError } from "#shared/utils/guild-errors";
import { logSettingSection, permissionName } from "#shared/utils/guild-errors";

/**
 * The words of the error log, built from an entry. Nothing here reads a
 * store: the translations and the names are handed in, so every helper is
 * tested with plain values.
 */

/** The translation calls of `useI18n()` the helpers need, and the locale's way to join a list. */
export interface GuildErrorText {
	ts: (key: string, params?: Record<string, string | number>) => string;
	has: (key: string) => boolean;
	/** "a, b and c" in the reader's language. */
	list: (items: Array<string>) => string;
	/** The name of a setting, by its flat key. */
	setting: (key: string) => string;
	/** The name of a channel of the server, or `null` when it is gone. */
	channel: (id: string) => string | null;
}

export interface GuildErrorWords {
	/** What failed. */
	title: string;
	/** Why it failed. */
	reason: string;
	/** What to do about it. */
	fix: string;
	/** The section that holds the setting to change, when there is one. */
	section: string | null;
}

// Discord's JSON error codes the page has a fix for (`RESTJSONErrorCodes`).
const MissingAccess = 50_001;
const MissingPermissions = 50_013;
const UnknownChannel = 10_003;
const UnknownMember = 10_007;
const UnknownRole = 10_011;

const KEY = "guild_settings.errors";

function channelLabel(id: string | null, text: GuildErrorText): string | null {
	if (id === null) {
		return null;
	}
	const name = text.channel(id);
	return name === null ? text.ts(`${KEY}.deleted_channel`) : `#${name}`;
}

function errorTitle(entry: GuildError, text: GuildErrorText): string {
	if (entry.source._tag === "Log") {
		return text.ts(`${KEY}.source.log`, { setting: text.setting(entry.source.key) });
	}
	if (entry.source._tag === "AutoModerationRuleLog") {
		return text.ts(`${KEY}.source.rule_log`, { rule: entry.source.ruleName });
	}
	const taskKey = `${KEY}.source.undo.${entry.source.task}`;
	const params = { case: entry.source.caseId };
	return text.has(taskKey)
		? text.ts(taskKey, params)
		: text.ts(`${KEY}.source.undo_other`, params);
}

function refusedFix(code: number, channel: string | null, text: GuildErrorText): string {
	switch (code) {
		case MissingAccess:
			return channel === null
				? text.ts(`${KEY}.fix.refused_access_server`)
				: text.ts(`${KEY}.fix.refused_access`, { channel });
		case MissingPermissions:
			return text.ts(`${KEY}.fix.refused_permissions`);
		case UnknownChannel:
			return text.ts(`${KEY}.fix.channel_deleted`);
		case UnknownMember:
			return text.ts(`${KEY}.fix.refused_member`);
		case UnknownRole:
			return text.ts(`${KEY}.fix.refused_role`);
		default:
			return text.ts(`${KEY}.fix.refused_other`);
	}
}

/** The section that holds what a failed log was sent by: its setting, or the auto-moderation rule. */
function settingSection(entry: GuildError): string | null {
	switch (entry.source._tag) {
		case "Log":
			return logSettingSection(entry.source.key);
		case "AutoModerationRuleLog":
			return "automod";
		case "ModerationUndo":
			return null;
	}
}

/** What failed, why, and how to fix it. */
export function describeGuildError(entry: GuildError, text: GuildErrorText): GuildErrorWords {
	const title = errorTitle(entry, text);
	const channel = channelLabel(entry.channelId, text);
	const section = settingSection(entry);
	const { cause } = entry;

	switch (cause._tag) {
		case "MissingPermissions": {
			const permissions = text.list(cause.permissions.map(permissionName));
			return channel === null
				? {
						fix: text.ts(`${KEY}.fix.permissions_server`, { permissions }),
						reason: text.ts(`${KEY}.cause.permissions_server`, { permissions }),
						section: null,
						title,
					}
				: {
						fix: text.ts(`${KEY}.fix.permissions_channel`, { channel, permissions }),
						reason: text.ts(`${KEY}.cause.permissions_channel`, {
							channel,
							permissions,
						}),
						section: null,
						title,
					};
		}
		case "ChannelDeleted":
			return {
				fix: text.ts(`${KEY}.fix.channel_deleted`),
				reason: text.ts(`${KEY}.cause.channel_deleted`),
				section,
				title,
			};
		case "DiscordRefused":
			return {
				fix: refusedFix(cause.code, channel, text),
				reason: text.ts(`${KEY}.cause.refused`, { code: cause.code }),
				section: cause.code === UnknownChannel ? section : null,
				title,
			};
	}
}

import type {
	AntiNukeCategory,
	AntiNukeOutcome,
	AntiNukePunishment,
} from "#shared/utils/anti-nuke";
import type { LogsPillTone } from "~/components/guild/logs/Pill.vue";

/**
 * The audit log actions an incident lists, by their `AuditLogEvent` number:
 * inlined, not read from `discord-api-types`, as module-scope code here does.
 * An action this list lacks reads as its number.
 */
export const ANTI_NUKE_ACTION_KEYS: Readonly<Record<number, string>> = {
	1: "guild_settings.antinuke.actions.guild_update",
	10: "guild_settings.antinuke.actions.channel_create",
	11: "guild_settings.antinuke.actions.channel_update",
	12: "guild_settings.antinuke.actions.channel_delete",
	13: "guild_settings.antinuke.actions.overwrite_create",
	14: "guild_settings.antinuke.actions.overwrite_update",
	15: "guild_settings.antinuke.actions.overwrite_delete",
	20: "guild_settings.antinuke.actions.member_kick",
	21: "guild_settings.antinuke.actions.member_prune",
	22: "guild_settings.antinuke.actions.member_ban",
	28: "guild_settings.antinuke.actions.bot_add",
	30: "guild_settings.antinuke.actions.role_create",
	31: "guild_settings.antinuke.actions.role_update",
	32: "guild_settings.antinuke.actions.role_delete",
	50: "guild_settings.antinuke.actions.webhook_create",
	51: "guild_settings.antinuke.actions.webhook_update",
	52: "guild_settings.antinuke.actions.webhook_delete",
	62: "guild_settings.antinuke.actions.emoji_delete",
	92: "guild_settings.antinuke.actions.sticker_delete",
	132: "guild_settings.antinuke.actions.sound_delete",
};

export const ANTI_NUKE_CATEGORY_ICONS: Readonly<Record<AntiNukeCategory, string>> = {
	Bots: "lucide:bot",
	Channels: "lucide:hash",
	Expressions: "lucide:smile",
	Members: "lucide:user-x",
	Roles: "lucide:at-sign",
	Server: "lucide:server",
	Webhooks: "lucide:webhook",
};

export const ANTI_NUKE_CATEGORY_LABEL_KEYS: Readonly<Record<AntiNukeCategory, string>> = {
	Bots: "guild_settings.antinuke.categories.bots.label",
	Channels: "guild_settings.antinuke.categories.channels.label",
	Expressions: "guild_settings.antinuke.categories.expressions.label",
	Members: "guild_settings.antinuke.categories.members.label",
	Roles: "guild_settings.antinuke.categories.roles.label",
	Server: "guild_settings.antinuke.categories.server.label",
	Webhooks: "guild_settings.antinuke.categories.webhooks.label",
};

export const ANTI_NUKE_CATEGORY_HELP_KEYS: Readonly<Record<AntiNukeCategory, string>> = {
	Bots: "guild_settings.antinuke.categories.bots.help",
	Channels: "guild_settings.antinuke.categories.channels.help",
	Expressions: "guild_settings.antinuke.categories.expressions.help",
	Members: "guild_settings.antinuke.categories.members.help",
	Roles: "guild_settings.antinuke.categories.roles.help",
	Server: "guild_settings.antinuke.categories.server.help",
	Webhooks: "guild_settings.antinuke.categories.webhooks.help",
};

export const ANTI_NUKE_PUNISHMENT_KEYS: Readonly<Record<AntiNukePunishment, string>> = {
	Ban: "guild_settings.antinuke.punishments.ban",
	Kick: "guild_settings.antinuke.punishments.kick",
	StripRoles: "guild_settings.antinuke.punishments.strip_roles",
	Timeout: "guild_settings.antinuke.punishments.timeout",
};

export const ANTI_NUKE_OUTCOME_KEYS: Readonly<Record<AntiNukeOutcome, string>> = {
	Failed: "guild_settings.antinuke.incidents.outcomes.failed",
	Punished: "guild_settings.antinuke.incidents.outcomes.punished",
	Reported: "guild_settings.antinuke.incidents.outcomes.reported",
};

/** The tone of an outcome's pill: the fill and the border carry it, the label says it too. */
export const ANTI_NUKE_OUTCOME_TONES: Readonly<Record<AntiNukeOutcome, LogsPillTone>> = {
	Failed: "error",
	Punished: "success",
	Reported: "warning",
};

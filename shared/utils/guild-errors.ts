import type { InferOutput } from "valibot";
import {
	array,
	integer,
	isoTimestamp,
	literal,
	minValue,
	nullable,
	number,
	object,
	pipe,
	regex,
	safeParse,
	string,
	variant,
} from "valibot";

/**
 * The error log of a server: what the bot failed to do there in the last 7
 * days, read from the bot's `GET /guilds/:guild/errors`
 * (`projects/bot/src/lib/guild-errors/` in wolfstar-project/wolfstar). The bot
 * keeps it in Redis, not in the database, so it is only read through its API.
 */

/** How long the bot keeps a failure after it last happened, in days. */
export const GUILD_ERROR_RETENTION_DAYS = 7;

/** The ID of a failure, as the bot's `getGuildErrorId` writes it. */
export const GUILD_ERROR_ID_PATTERN = /^[\da-f]{16}$/u;

const SnowflakeSchema = pipe(string(), regex(/^\d{17,20}$/u));

const SourceSchema = variant("_tag", [
	/** Sending a log to the channel of a setting, by its flat key (`logsMemberAdd`). */
	object({ _tag: literal("Log"), key: string() }),
	/** Undoing a temporary case when its time was up (`moderationEndMute`). */
	object({
		_tag: literal("ModerationUndo"),
		task: string(),
		caseId: pipe(number(), integer(), minValue(1)),
	}),
	/** Sending the log of an auto-moderation rule to the log channel of the rule. */
	object({ _tag: literal("AutoModerationRuleLog"), ruleId: string(), ruleName: string() }),
]);

const CauseSchema = variant("_tag", [
	/** The permissions the bot lacks, by their names in `PermissionFlagsBits`. */
	object({ _tag: literal("MissingPermissions"), permissions: array(string()) }),
	/** The channel of the setting is gone, so the bot cleared the setting. */
	object({ _tag: literal("ChannelDeleted") }),
	/** Discord refused the request with this JSON error code. */
	object({ _tag: literal("DiscordRefused"), code: pipe(number(), integer()) }),
]);

const EntrySchema = object({
	id: pipe(string(), regex(GUILD_ERROR_ID_PATTERN)),
	source: SourceSchema,
	cause: CauseSchema,
	channelId: nullable(SnowflakeSchema),
	count: pipe(number(), integer(), minValue(1)),
	firstAt: pipe(string(), isoTimestamp()),
	lastAt: pipe(string(), isoTimestamp()),
});

export type GuildError = InferOutput<typeof EntrySchema>;
export type GuildErrorSource = GuildError["source"];
export type GuildErrorCause = GuildError["cause"];

export interface GuildErrorLog {
	/** The latest first. */
	entries: Array<GuildError>;
}

/**
 * Reads the answer of the bot. An entry that does not fit is left out rather
 * than failing the whole log: a bot that is newer than the dashboard may
 * record a kind of failure this page does not know yet.
 */
export function parseGuildErrorLog(value: unknown): GuildErrorLog {
	const entries =
		typeof value === "object" && value !== null && "entries" in value ? value.entries : null;
	if (!Array.isArray(entries)) {
		return { entries: [] };
	}

	return {
		entries: entries.flatMap((entry: unknown) => {
			const result = safeParse(EntrySchema, entry);
			return result.success ? [result.output] : [];
		}),
	};
}

/**
 * Discord's name of a permission, as its settings show it, from its name in
 * `PermissionFlagsBits`. Most read as their words (`ManageRoles`, Manage Roles);
 * the others are named here.
 */
const PERMISSION_NAMES = new Map<string, string>([
	["ModerateMembers", "Timeout Members"],
	["SendMessagesInThreads", "Send Messages in Threads"],
	["SendTTSMessages", "Send Text-to-Speech Messages"],
	["UseApplicationCommands", "Use Application Commands"],
	["ViewAuditLog", "View Audit Log"],
	["ViewChannel", "View Channels"],
]);

export function permissionName(name: string): string {
	return PERMISSION_NAMES.get(name) ?? name.replaceAll(/([a-z])([A-Z])/gu, "$1 $2");
}

/**
 * The dashboard section that holds the setting of a log, so the page can
 * send an administrator to fix it.
 */
export function logSettingSection(key: string): string {
	if (key.startsWith("moderation")) {
		return "moderation";
	}
	if (key.startsWith("honeypot")) {
		return "honeypot";
	}
	if (key.startsWith("automod")) {
		return "automod";
	}
	return "channels";
}

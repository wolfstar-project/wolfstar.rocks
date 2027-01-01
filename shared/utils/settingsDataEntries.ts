import type {
	ListSettingKey,
	RoleEntry,
	SettingEntry,
	SingleSettingKey,
	ToggleSettingKey,
} from "../types/configurableData";
import type { ChoiceSettingKey, NumberSettingKey, TextSettingKey } from "./settings-choices";

/**
 * The dashboard-managed settings of the V7 contract, grouped the way the
 * dashboard's sections present them. The keys are the bot's flat `GuildData`
 * keys (`projects/bot/src/lib/database/settings/configuration.ts`); the English
 * copy here is the fallback for `settings.entries.<key>.*` in the locale files.
 */

// #region Roles

export const ConfigurableRoleToggles: SettingEntry<ToggleSettingKey>[] = [
	{
		key: "rolesRemoveInitial",
		name: "Remove initial",
		description:
			"When enabled, claiming a public role automatically removes the initial roles.",
	},
];

export const ConfigurableRoles: RoleEntry[] = [
	{
		key: "rolesAdmin",
		name: "Administrator",
		description:
			'The administrator roles. Administrators have access to all moderation and management commands. Defaults to anyone with the "Manage Server" permission.',
		many: true,
		group: "standard",
	},
	{
		key: "rolesModerator",
		name: "Moderator",
		description:
			"The moderator roles. Moderators have access to almost all moderation commands. Defaults to anyone who can ban members",
		many: true,
		group: "standard",
	},
	{
		key: "rolesInitial",
		name: "Initial",
		description: "The initial roles are assigned to every member as soon as they join.",
		many: true,
		group: "standard",
	},
	{
		key: "rolesInitialHumans",
		name: "Initial (humans)",
		description: "Assigned to human members as soon as they join.",
		many: true,
		group: "standard",
	},
	{
		key: "rolesInitialRobots",
		name: "Initial (bots)",
		description: "Assigned to bots as soon as they are added to the server.",
		many: true,
		group: "standard",
	},
	{
		key: "rolesMuted",
		name: "Muted",
		description:
			"The muted role, if configured, is assigned to muted users. If no muted role is set, you are prompted to create one.",
		many: false,
		group: "standard",
	},
	{
		key: "rolesPublic",
		name: "Public roles",
		description:
			'The public roles. These can be claimed by any user using the "roles" command.',
		many: true,
		group: "standard",
	},
	{
		key: "rolesRestrictedReaction",
		name: "Restricted reaction",
		description: "Assigned to members whose reactions are restricted.",
		many: false,
		group: "restricted",
	},
	{
		key: "rolesRestrictedEmbed",
		name: "Restricted embed",
		description: "Assigned to members who are restricted from embedding links.",
		many: false,
		group: "restricted",
	},
	{
		key: "rolesRestrictedAttachment",
		name: "Restricted attachment",
		description: "Assigned to members who are restricted from uploading attachments.",
		many: false,
		group: "restricted",
	},
	{
		key: "rolesRestrictedEmoji",
		name: "Restricted emoji",
		description: "Assigned to members who are restricted from using external emojis.",
		many: false,
		group: "restricted",
	},
	{
		key: "rolesRestrictedVoice",
		name: "Restricted voice",
		description: "Assigned to members who are restricted from joining voice channels.",
		many: false,
		group: "restricted",
	},
];

// #endregion

// #region Moderation

export const ConfigurableModerationChannels: SettingEntry<SingleSettingKey>[] = [
	{
		key: "moderationChannel",
		name: "Moderation logs",
		description: "Receives all moderation case logs. Required for the options below to work.",
	},
];

export const ConfigurableModerationToggles: SettingEntry<ToggleSettingKey>[] = [
	{
		key: "moderationTrackBans",
		name: "Track manual bans",
		description: "Opens a moderation case when a member is banned or unbanned by hand.",
	},
	{
		key: "moderationTrackTimeouts",
		name: "Track manual timeouts",
		description: "Opens a moderation case when a member is timed out by hand.",
	},
	{
		key: "moderationTrackKicks",
		name: "Track manual kicks",
		description:
			"Opens a moderation case when a member is kicked by hand. WolfStar reads the audit log for every member who leaves, so it needs View Audit Log.",
	},
	{
		key: "moderationTrackRoles",
		name: "Track manual roles",
		description:
			"Mutes or restricts a member, as the commands do, when someone gives them the muted role or a restriction role by hand.",
	},
	{
		key: "moderationMuteTimeout",
		name: "Use a Discord timeout when the duration allows it",
		description:
			"A mute times the member out when its duration is 28 days at most. A permanent or longer mute gives the muted role. Turned off, a mute always gives the muted role.",
	},
	{
		key: "moderationDehoist",
		name: "Dehoist names",
		description:
			"Cleans the names of the members when they join or change them: what lists a name above the others goes, and fancy fonts, symbols and emojis become plain letters. Accents stay, and sticky nicknames and members who can manage nicknames are left alone.",
	},
	{
		key: "moderationDefaultWarnThresholds",
		name: "Default warning thresholds",
		description:
			"While the server has no warning thresholds of its own, 3 warnings mute for 30 minutes, 5 kick and 7 ban. The ones added under Warning thresholds below, or with /warn-thresholds add, replace them.",
	},
];

/** The channels `/lockdown channels:configured` locks together. */
export const ModerationLockdownChannels: SettingEntry<"moderationLockdownChannels"> = {
	key: "moderationLockdownChannels",
	name: "Lockdown channels",
	description:
		"The channels /lockdown channels:configured locks and unlocks together, up to 25: the ones a raid writes in, not the ones the staff and the bots work in. A deleted channel leaves the list.",
};

/**
 * What the moderation commands answer in the channel instead of the bot's own
 * line, in the order of the commands.
 */
export const ConfigurableModerationResponses: SettingEntry<TextSettingKey>[] = [
	{
		key: "messagesResponseBan",
		name: "Ban response",
		description: "After /ban add. The case number and the reason stay under it.",
	},
	{
		key: "messagesResponseUnban",
		name: "Unban response",
		description: "After /ban remove. The case number and the reason stay under it.",
	},
	{
		key: "messagesResponseSoftban",
		name: "Softban response",
		description: "After /softban. The case number and the reason stay under it.",
	},
	{
		key: "messagesResponseKick",
		name: "Kick response",
		description: "After /kick. The case number and the reason stay under it.",
	},
	{
		key: "messagesResponseMute",
		name: "Mute response",
		description: "After /mute add. The case number and the reason stay under it.",
	},
	{
		key: "messagesResponseUnmute",
		name: "Unmute response",
		description: "After /mute remove. The case number and the reason stay under it.",
	},
];

export const ConfigurableModerationNumbers: SettingEntry<NumberSettingKey>[] = [
	{
		key: "moderationConfirmRecentMinutes",
		name: "Confirm a second action",
		description:
			"Asks before acting on a member who got a case within these minutes, so two moderators do not punish twice. 0 never asks.",
	},
];

// #endregion

// #region Auto-moderation

export const ConfigurableAutomodChannels: SettingEntry<SingleSettingKey>[] = [
	{
		key: "automodChannel",
		name: "Auto-moderation logs",
		description: "Receives a log message when an auto-moderation rule acts on a message.",
	},
];

export const ConfigurableAutomodToggles: SettingEntry<ToggleSettingKey>[] = [
	{
		key: "automodTrackNative",
		name: "Track Discord AutoMod",
		description: "Also logs the actions taken by Discord's own AutoMod rules.",
	},
];

// #endregion

// #region Logs

export const ConfigurableLoggingChannels: SettingEntry<SingleSettingKey>[] = [
	{
		key: "logsMemberAdd",
		name: "Member add logs",
		description: "Receives a log message when a member joins the server.",
	},
	{
		key: "logsMemberRemove",
		name: "Member remove logs",
		description: "Receives a log message when a member leaves, is kicked, or is banned.",
	},
	{
		key: "logsMemberNicknameUpdate",
		name: "Member nickname update logs",
		description: "Receives a log message when a member changes their nickname.",
	},
	{
		key: "logsMemberUsernameUpdate",
		name: "Member username update logs",
		description: "Receives a log message when a member changes their username.",
	},
	{
		key: "logsBoosts",
		name: "Boost logs",
		description:
			"Receives a log message when a member starts boosting the server and when they stop, with how long they boosted for.",
	},
	{
		key: "logsMessageDelete",
		name: "Message delete logs",
		description: "Receives a log message when a message is deleted.",
	},
	{
		key: "logsMessageDeleteNsfw",
		name: "NSFW message delete logs",
		description: "Receives a log message when a message from an NSFW channel is deleted.",
	},
	{
		key: "logsMessageUpdate",
		name: "Message update logs",
		description: "Receives a log message when a message is edited.",
	},
	{
		key: "logsMessageUpdateNsfw",
		name: "NSFW message update logs",
		description: "Receives a log message when a message from an NSFW channel is edited.",
	},
	{
		key: "logsImage",
		name: "Image logs",
		description: "Receives re-uploaded copies of images posted in the server.",
	},
	{
		key: "logsPrune",
		name: "Bulk delete logs",
		description:
			"Receives a log message when many messages are deleted at once, for example with a prune.",
	},
	{
		key: "logsReactionEmojiAdd",
		name: "Reaction add logs",
		description: "Receives a log message when a reaction is added to a message.",
	},
	{
		key: "logsReactionEmojiRemove",
		name: "Reaction remove logs",
		description: "Receives a log message when a reaction is removed from a message.",
	},
	{
		key: "logsChannelCreate",
		name: "Channel create logs",
		description: "Receives a log message when a new channel is created.",
	},
	{
		key: "logsChannelUpdate",
		name: "Channel update logs",
		description:
			"Receives a log message when any channel is updated, including the changes made.",
	},
	{
		key: "logsChannelDelete",
		name: "Channel delete logs",
		description: "Receives a log message when a channel is deleted.",
	},
	{
		key: "logsEmojiCreate",
		name: "Emoji create logs",
		description: "Receives a log message when a new emoji is created.",
	},
	{
		key: "logsEmojiUpdate",
		name: "Emoji update logs",
		description: "Receives a log message when an emoji is updated, including the changes made.",
	},
	{
		key: "logsEmojiDelete",
		name: "Emoji delete logs",
		description: "Receives a log message when an emoji is deleted.",
	},
	{
		key: "logsRoleCreate",
		name: "Role create logs",
		description: "Receives a log message when a new role is created.",
	},
	{
		key: "logsRoleUpdate",
		name: "Role update logs",
		description: "Receives a log message when a role is updated, including the changes made.",
	},
	{
		key: "logsRoleDelete",
		name: "Role delete logs",
		description: "Receives a log message when a role is deleted.",
	},
	{
		key: "logsServerUpdate",
		name: "Server update logs",
		description:
			"Receives a log message when the server settings are updated, including the changes made.",
	},
	{
		key: "logsInvites",
		name: "Invite logs",
		description: "Receives a log message when an invite is created or deleted.",
	},
	{
		key: "logsThreads",
		name: "Thread logs",
		description:
			"Receives a log message when a thread is created, deleted, renamed, archived or locked.",
	},
	{
		key: "logsEvents",
		name: "Event logs",
		description:
			"Receives a log message when a scheduled event is created, changed, started, ended or deleted.",
	},
	{
		key: "logsExpressions",
		name: "Sticker and sound logs",
		description:
			"Receives a log message when a sticker or a soundboard sound is created, changed or deleted.",
	},
	{
		key: "logsIntegrations",
		name: "App and webhook logs",
		description:
			"Receives a log message when an app is added or removed, and when the webhooks of a channel change.",
	},
];

export const ConfigurableIgnoreChannels: SettingEntry<ListSettingKey>[] = [
	{
		key: "logsIgnoreAll",
		name: "All logs",
		description: "Channels excluded from all types of logging.",
	},
	{
		key: "logsIgnoreMessages",
		name: "Message logs",
		description: "Channels excluded from deleted-message and edited-message logging.",
	},
	{
		key: "logsIgnoreReactions",
		name: "Reaction logs",
		description: "Channels excluded from reaction logging.",
	},
];

export const ConfigurableLogToggles: SettingEntry<ToggleSettingKey>[] = [
	{
		key: "logsReactionEmojiIncludeTwemoji",
		name: "Twemoji reactions",
		description:
			"When a member reacts with a Twemoji, the reaction is sent to the reaction log channels.",
	},
];

/** How the logs reach their channels and how they look, whatever the event. */
export const ConfigurableLogDeliveryToggles: SettingEntry<ToggleSettingKey>[] = [
	{
		key: "logsWebhooks",
		name: "Send through webhooks",
		description:
			"WolfStar creates a webhook in each log channel, whose name and avatar you can change. Without Manage Webhooks a channel gets the logs as before; the moderation log and the reports are always WolfStar's own messages.",
	},
	{
		key: "logsComponentsLayout",
		name: "Experimental logs layout",
		description:
			"Experimental. The logs of the events of the server, such as members joining or leaving and changes to channels, roles and emojis, are sent in a new layout: a title, the changes and the images that changed. Off, they are sent as embeds. The moderation log, the reports, the honeypot and the auto-moderation logs are not changed.",
	},
];

export const ConfigurableLogChoices: SettingEntry<Extract<ChoiceSettingKey, `logs${string}`>>[] = [
	{
		key: "logsMessageUpdateStyle",
		name: "Edited messages",
		description: "How the log of an edited message shows what changed.",
	},
];

// #endregion

// #region Commands

export const ConfigurableCommandChannels: SettingEntry<ListSettingKey>[] = [
	{
		key: "commandsDisabledChannels",
		name: "Disabled channels",
		description: "Every command is ignored here, whatever its own settings say.",
	},
];

// #endregion

// #region Reports

export const ConfigurableReportChannels: SettingEntry<SingleSettingKey>[] = [
	{
		key: "reportsChannel",
		name: "Reports channel",
		description: "Receives the reports members file. Reports are off until a channel is set.",
	},
];

export const ConfigurableReportRoles: SettingEntry<SingleSettingKey>[] = [
	{
		key: "reportsRole",
		name: "Notified role",
		description: "Mentioned in the reports channel when a new report comes in.",
	},
];

export const ConfigurableReportToggles: SettingEntry<ToggleSettingKey>[] = [
	{
		key: "reportsAnonymous",
		name: "Anonymous reports",
		description: "Hides who filed a report from the moderators reading it.",
	},
	{
		key: "reportsNotify",
		name: "Notify reporter",
		description: "Tells the reporter when a moderator acts on or dismisses their report.",
	},
];

// #endregion

// #region Honeypot

/**
 * The settings that make the trap: its channel (set means on), what it does to
 * who it catches, and the warning. When the dashboard writes them the bot is
 * told, and posts, rewrites or takes down the warning in the channel to match;
 * the server checks the bot's permissions there first.
 */
export const HoneypotTrapSettings = {
	honeypotAction: {
		key: "honeypotAction",
		name: "Honeypot action",
		description: "What WolfStar does to who writes in the honeypot channel.",
	},
	honeypotChannel: {
		key: "honeypotChannel",
		name: "Honeypot channel",
		description: "Nobody is caught while it is not set.",
	},
	honeypotWarning: {
		key: "honeypotWarning",
		name: "Honeypot warning",
		description:
			"Without it the channel says nothing, which is harder for a bot to learn to avoid, and for a member too.",
	},
} as const satisfies {
	[Key in "honeypotAction" | "honeypotChannel" | "honeypotWarning"]: SettingEntry<Key>;
};

export const ConfigurableHoneypotChannels: SettingEntry<SingleSettingKey>[] = [
	{
		key: "honeypotLogChannel",
		name: "Honeypot catches channel",
		description:
			"Every member it caught, with what they sent. The case still goes to the moderation logs.",
	},
];

export const ConfigurableHoneypotToggles: SettingEntry<ToggleSettingKey>[] = [
	{
		key: "honeypotDirectMessage",
		name: "Tell caught members why",
		description:
			"Tells the member it caught why, in a direct message. A hacked account that is softbanned can come back once its owner has it again.",
	},
	{
		key: "honeypotRandomName",
		name: "Rename honeypot daily",
		description: "The bots cannot avoid the channel by its name.",
	},
	{
		key: "honeypotChaosName",
		name: "Random characters as name",
		description:
			"The daily name is random characters instead of a name from WolfStar's list, against the bots that keep a list of channel names. While on, it takes the place of the daily rename.",
	},
	{
		key: "honeypotKeepActive",
		name: "Keep honeypot active",
		description:
			"WolfStar sends a message there every day, so the channel does not look abandoned.",
	},
	{
		key: "honeypotForwardMessage",
		name: "Forward the caught message",
		description:
			"Forwards what the member sent to the catches channel before WolfStar deletes it, attachments included. Needs a catches channel.",
	},
	{
		key: "honeypotTimeoutFirst",
		name: "Time out first",
		description:
			"Times the member out for an hour before the softban or the ban, so a hacked account that comes back at once still cannot write. A kick gets no timeout.",
	},
	{
		key: "honeypotRecentDelete",
		name: "Delete only recent messages",
		description:
			"A softban or a ban deletes what the member sent in the last 15 minutes instead of the last hour, which keeps more of the history of the channels.",
	},
	{
		key: "honeypotEnsureDeletion",
		name: "Ensure deletion",
		description:
			"Two minutes after the action, WolfStar looks for what the member left in the channels and deletes it, since a ban does not always delete everything.",
	},
];

// #endregion

// #region Appeals

/** The switch of the appeals, shown as the module's own. */
export const ConfigurableAppealSwitch: SettingEntry<ToggleSettingKey>[] = [
	{
		key: "appealsEnabled",
		name: "Appeals",
		description: "Lets the members appeal their bans, mutes and warnings.",
	},
];

export const ConfigurableAppealChannels: SettingEntry<SingleSettingKey>[] = [
	{
		key: "appealsChannel",
		name: "Appeals channel",
		description:
			"Where the moderators accept or deny them. An appeal sent while it is not set never reaches them.",
	},
];

export const ConfigurableAppealToggles: SettingEntry<ToggleSettingKey>[] = [
	{
		key: "appealsBans",
		name: "Appealable bans",
		description: "Banned members can appeal; they do not need to be in the server.",
	},
	{
		key: "appealsMutes",
		name: "Appealable mutes",
		description: "Muted and timed out members can appeal while it lasts.",
	},
	{
		key: "appealsWarnings",
		name: "Appealable warnings",
		description:
			"Warned members can appeal their warnings; accepting an appeal removes that warning.",
	},
];

/** Who reviews the appeals besides the moderators, and who is told of a new one. */
export const ConfigurableAppealRoles: SettingEntry<ListSettingKey>[] = [
	{
		key: "appealsManagerRoles",
		name: "Appeal manager roles",
		description:
			"Review the appeals besides the moderators and the administrators: they can approve and deny them.",
	},
	{
		key: "appealsPingRoles",
		name: "Appeal ping roles",
		description: "Mentioned in the appeals channel when an appeal arrives.",
	},
];

/** How the staff is set up to review: the one choice among the appeal settings. */
export const AppealThreadSetting = {
	key: "appealsThread",
	name: "Appeal threads",
	description: "Whether each appeal gets a thread for the staff, and of which kind.",
} as const satisfies SettingEntry<"appealsThread">;

export const ConfigurableAppealReviewToggles: SettingEntry<ToggleSettingKey>[] = [
	{
		key: "appealsAnonymous",
		name: "Anonymous decisions",
		description:
			"The member is never told who decided their appeal. The appeals channel still shows it.",
	},
];

export const ConfigurableAppealNumbers: SettingEntry<NumberSettingKey>[] = [
	{
		key: "appealsCooldownDays",
		name: "Appeal cooldown",
		description: "How many days a member waits to appeal again after a denial. 0 is no wait.",
	},
	{
		key: "appealsMaxActive",
		name: "Pending appeals per member",
		description: "How many appeals a member can have waiting for a decision at once.",
	},
];

export const ConfigurableAppealLimitToggles: SettingEntry<ToggleSettingKey>[] = [
	{
		key: "appealsBlockOnDenial",
		name: "Block on denial",
		description:
			"A denial blocks the member from appealing again until the staff unblocks them with /appeal unblock.",
	},
];

// #endregion

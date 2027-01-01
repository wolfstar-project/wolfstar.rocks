import type { VerificationStagesRecord } from "#server/utils/verification/store";
import type { VerificationReadinessInput } from "#shared/utils/verification-stages";
import type { APIGuild, APIGuildMember, APIOverwrite, APIRole } from "discord-api-types/v10";
import { applicationId } from "#server/utils/command-permissions/discord";
import { memberChannelPermissions, memberPermissions } from "#server/utils/discord/admin";
import { useApi } from "#server/utils/shared";
import { ChannelType, GuildFeature, PermissionFlagsBits } from "discord-api-types/v10";

/** What the bot needs in a channel to report the verification, or to post its message, there. */
const ChannelPermissions = {
	ViewChannel: PermissionFlagsBits.ViewChannel,
	SendMessages: PermissionFlagsBits.SendMessages,
	EmbedLinks: PermissionFlagsBits.EmbedLinks,
} as const;

const TEXT_CHANNEL_TYPES: ReadonlySet<ChannelType> = new Set([
	ChannelType.GuildText,
	ChannelType.GuildAnnouncement,
]);

/** A channel of the server, with what decides who can do what in it. */
interface VerificationChannel {
	id: string;
	type: ChannelType;
	permission_overwrites?: readonly APIOverwrite[];
}

/**
 * What Discord says of a server that decides whether the bot can run its
 * verification: its features, its roles and channels, the bot's own member, and
 * whether Discord's own onboarding is on.
 */
export interface VerificationDiscordFacts {
	/** The server, with the roles as they are now. */
	guild: APIGuild;
	/** The bot's own member in the server. */
	bot: APIGuildMember;
	channels: readonly VerificationChannel[];
	nativeOnboarding: boolean;
}

/**
 * Asks Discord for the facts, fresh: `guild` comes from a cache an hour old,
 * and a permission granted, or Community turned on, a minute ago must count.
 */
export async function fetchVerificationDiscordFacts(
	guild: APIGuild,
): Promise<VerificationDiscordFacts> {
	const api = useApi();
	const [live, roles, channels, bot] = await Promise.all([
		api.guilds.get(guild.id),
		api.guilds.getRoles(guild.id),
		api.guilds.getChannels(guild.id),
		api.guilds.getMember(guild.id, applicationId()),
	]);
	// Discord has no onboarding to read for a server without Community.
	const onboarding = live.features.includes(GuildFeature.Community)
		? await api.guilds.getOnboarding(guild.id)
		: null;
	return {
		bot,
		channels,
		guild: { ...guild, features: live.features, roles },
		nativeOnboarding: onboarding?.enabled === true,
	};
}

/** The permissions of `required` the bot lacks in a channel, by Discord's names. */
function missingIn(
	facts: VerificationDiscordFacts,
	channel: VerificationChannel,
	required: Record<string, bigint>,
): string[] {
	const held = memberChannelPermissions(facts.guild, facts.bot, channel);
	return Object.entries(required)
		.filter(([, flag]) => (held & flag) !== flag)
		.map(([name]) => name);
}

/** Why the bot cannot post the verification in a channel. */
export type VerificationChannelFailure =
	| { code: "notTextChannel" }
	| { code: "permissions"; missing: string[] };

/**
 * Checks a channel the verification posts in: a text or announcement channel
 * of the server where the bot sees, writes and embeds.
 *
 * @returns What is wrong with it, `null` when the bot can post there.
 */
export function checkVerificationChannel(
	facts: VerificationDiscordFacts,
	channelId: string,
): VerificationChannelFailure | null {
	const channel = facts.channels.find((candidate) => candidate.id === channelId);
	if (!channel || !TEXT_CHANNEL_TYPES.has(channel.type)) return { code: "notTextChannel" };

	const missing = missingIn(facts, channel, ChannelPermissions);
	return missing.length > 0 ? { code: "permissions", missing } : null;
}

/** The position of the bot's highest role: it gives only the roles below it. */
function highestRolePosition(roles: readonly APIRole[], bot: APIGuildMember): number {
	const held = new Set(bot.roles);
	return roles.reduce((top, role) => (held.has(role.id) ? Math.max(top, role.position) : top), 0);
}

/**
 * Whether the bot can give a role to a member who passes a stage: a role of
 * the server that is not `@everyone`, that no integration manages, and that
 * sits below the bot's own highest role.
 */
export function canGiveVerificationRole(facts: VerificationDiscordFacts, roleId: string): boolean {
	const role = facts.guild.roles.find((candidate) => candidate.id === roleId);
	if (!role || role.id === facts.guild.id || role.managed) return false;
	return role.position < highestRolePosition(facts.guild.roles, facts.bot);
}

function logChannelReadiness(
	facts: VerificationDiscordFacts,
	channelId: string | null,
): VerificationReadinessInput["logChannel"] {
	if (channelId === null) return null;
	const failure = checkVerificationChannel(facts, channelId);
	if (failure === null) return { channelId, found: true, missing: [] };
	return failure.code === "notTextChannel"
		? { found: false }
		: { channelId, found: true, missing: failure.missing };
}

/** What the readiness check reads, from the stored verification and what Discord says. */
export function verificationReadinessInput(
	record: VerificationStagesRecord,
	facts: VerificationDiscordFacts,
): Omit<VerificationReadinessInput, "captchaAvailable" | "message"> {
	const permissions = memberPermissions(facts.guild, facts.bot);
	const isAdministrator = (permissions & PermissionFlagsBits.Administrator) !== 0n;
	const holds = (flag: bigint) => isAdministrator || (permissions & flag) === flag;

	return {
		bot: {
			highestRolePosition: highestRolePosition(facts.guild.roles, facts.bot),
			kickMembers: holds(PermissionFlagsBits.KickMembers),
			manageRoles: holds(PermissionFlagsBits.ManageRoles),
			moderateMembers: holds(PermissionFlagsBits.ModerateMembers),
		},
		community: facts.guild.features.includes(GuildFeature.Community),
		logChannel: logChannelReadiness(facts, record.logChannelId),
		flags: record.flags,
		nativeOnboarding: facts.nativeOnboarding,
		pendingRoleId: record.pendingRoleId,
		roles: facts.guild.roles
			// `@everyone` is no role a stage can give.
			.filter((role) => role.id !== facts.guild.id)
			.map((role) => ({ id: role.id, managed: role.managed, position: role.position })),
		stages: record.stages,
		verifiedRoleId: record.verifiedRoleId,
	};
}

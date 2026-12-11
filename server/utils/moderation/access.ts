import type { Snowflake } from "discord-api-types/v10";
import { PermissionFlagsBits } from "discord-api-types/v10";

/** What decides whether a member is at the moderator level of a guild. */
export interface CaseModeratorInput {
	userId: Snowflake;
	/** The owner of the guild, `null` when it is not known. */
	ownerId: Snowflake | null;
	roleIds: readonly Snowflake[];
	/** The member's server-wide permissions. */
	permissions: bigint;
	settings: {
		rolesModerator: readonly Snowflake[];
		rolesAdmin: readonly Snowflake[];
	};
}

/**
 * Whether a member is at the moderator level the bot's `/case` asks for: the
 * owner, the administrators (the `rolesAdmin` roles, or `Manage Server` when
 * there are none) and the `rolesModerator` roles. A guild with no moderator
 * roles asks for `Manage Server`, the permission `/case` is registered with.
 *
 * It decides who reads the note only the moderators see, and mirrors
 * `hasCommandPermissionLevel()` of the bot, which also checks it when a case
 * is changed.
 */
export function isCaseModerator(input: CaseModeratorInput): boolean {
	const { userId, ownerId, roleIds, permissions, settings } = input;
	if (userId === ownerId) return true;

	const holds = (roles: readonly Snowflake[]) => roles.some((role) => roleIds.includes(role));
	const manageGuild =
		(permissions & (PermissionFlagsBits.ManageGuild | PermissionFlagsBits.Administrator)) !==
		0n;
	const administrator =
		settings.rolesAdmin.length === 0 ? manageGuild : holds(settings.rolesAdmin);
	if (administrator) return true;

	return settings.rolesModerator.length === 0 ? manageGuild : holds(settings.rolesModerator);
}

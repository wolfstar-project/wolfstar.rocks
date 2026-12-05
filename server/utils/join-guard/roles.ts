import type { ReadonlyGuildData } from "#server/database/settings/types";
import type { APIGuild } from "discord-api-types/v10";
import { applicationId } from "#server/utils/command-permissions/discord";
import { findUnmanageableJoinGuardRole } from "#server/utils/join-guard/settings";
import { useApi } from "#server/utils/shared";
import { joinGuardErrors } from "#shared/errors";

/**
 * Refuses a pending or verified role the bot could not give, with 422
 * `joinguard.UNMANAGEABLE_ROLE`: the checkpoint would let nobody through,
 * or hold nobody. The bot's `manageableRole` serializer refuses the same roles
 * in `/conf`; only a role the change sets is checked, so a role that became
 * unmanageable later does not block the other settings.
 */
export async function assertJoinGuardRolesManageable(
	guild: APIGuild,
	changes: Partial<ReadonlyGuildData>,
): Promise<void> {
	const roleIds = [changes.joinGuardPendingRole, changes.joinGuardVerifiedRole].filter(
		(id): id is string => typeof id === "string",
	);
	if (roleIds.length === 0) return;

	const api = useApi();
	const [roles, bot] = await Promise.all([
		api.guilds.getRoles(guild.id),
		api.guilds.getMember(guild.id, applicationId()),
	]);
	if (findUnmanageableJoinGuardRole(guild.id, roles, bot.roles, roleIds) === null) return;

	throw joinGuardErrors.UNMANAGEABLE_ROLE();
}

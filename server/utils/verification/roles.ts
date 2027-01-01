import type { ReadonlyGuildData } from "#server/database/settings/types";
import type { APIGuild } from "discord-api-types/v10";
import { applicationId } from "#server/utils/command-permissions/discord";
import { useApi } from "#server/utils/shared";
import { findUnmanageableVerificationRole } from "#server/utils/verification/settings";
import { verificationErrors } from "#shared/errors";

/**
 * Refuses a pending or verified role the bot could not give, with 422
 * `verification.UNMANAGEABLE_ROLE`: the verification would let no flagged
 * member through, or hold none. The bot's `manageableRole` serializer refuses the same roles
 * in `/conf`; only a role the change sets is checked, so a role that became
 * unmanageable later does not block the other settings.
 */
export async function assertVerificationRolesManageable(
	guild: APIGuild,
	changes: Partial<ReadonlyGuildData>,
): Promise<void> {
	const roleIds = [changes.verificationPendingRole, changes.verificationVerifiedRole].filter(
		(id): id is string => typeof id === "string",
	);
	if (roleIds.length === 0) return;

	const api = useApi();
	const [roles, bot] = await Promise.all([
		api.guilds.getRoles(guild.id),
		api.guilds.getMember(guild.id, applicationId()),
	]);
	if (findUnmanageableVerificationRole(guild.id, roles, bot.roles, roleIds) === null) return;

	throw verificationErrors.UNMANAGEABLE_ROLE();
}

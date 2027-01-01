import type { ReadonlyGuildData } from "#server/database/settings/types";
import { verificationErrors } from "#shared/errors";

type VerificationRoles = Pick<
	ReadonlyGuildData,
	"verificationPendingRole" | "verificationVerifiedRole"
>;

/**
 * Refuses a change that would make one role the pending and the verified role
 * of the verification, with 422 `verification.SAME_ROLES`: every flagged member
 * who waits would hold the role that lets them in. The bot's serializer refuses it the
 * same way (`findVerificationSettingsConflict`), checked on what the settings end
 * up as.
 */
export function assertVerificationRolesDiffer(
	current: Readonly<VerificationRoles>,
	changes: Partial<ReadonlyGuildData>,
): void {
	if (!("verificationPendingRole" in changes) && !("verificationVerifiedRole" in changes)) return;

	const pending =
		changes.verificationPendingRole ??
		("verificationPendingRole" in changes ? null : current.verificationPendingRole);
	const verified =
		changes.verificationVerifiedRole ??
		("verificationVerifiedRole" in changes ? null : current.verificationVerifiedRole);
	if (pending === null || pending !== verified) return;

	throw verificationErrors.SAME_ROLES();
}

/** What of a role decides whether the bot can give it. */
interface ManageableRoleCandidate {
	id: string;
	position: number;
	managed?: boolean;
}

/**
 * The first of `roleIds` the bot could not give or take: one the server does
 * not have, `@everyone`, one an integration manages, or one at or above the
 * bot's own highest role. `null` when it can manage them all.
 */
export function findUnmanageableVerificationRole(
	guildId: string,
	roles: readonly ManageableRoleCandidate[],
	botRoleIds: readonly string[],
	roleIds: readonly string[],
): string | null {
	const held = new Set(botRoleIds);
	const highest = roles.reduce(
		(top, role) => (held.has(role.id) ? Math.max(top, role.position) : top),
		0,
	);
	for (const id of roleIds) {
		const role = roles.find((candidate) => candidate.id === id);
		if (!role || id === guildId || role.managed === true || role.position >= highest) {
			return id;
		}
	}
	return null;
}

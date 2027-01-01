import type {
	VerificationQueueMember,
	VerificationModeratorRequestBody,
	VerificationQueueEntry,
	VerificationQueueFilter,
	VerificationQueuePage,
	VerificationRequestState,
	VerificationTrust,
} from "#shared/utils/verification";
import type { APIGuildMember, APIUser, Snowflake } from "discord-api-types/v10";
import { db } from "#server/database/prisma";
import {
	countVerificationMembers,
	fetchVerificationMemberPage,
	fetchVerificationMemberRow,
	type VerificationMemberRecord,
} from "#server/database/settings/verification/members";
import {
	fetchVerificationRequestRow,
	submitVerificationRequest,
} from "#server/database/settings/verification/requests";
import { fallbackMember, resolveGuildMembers } from "#server/utils/audit/resolve-members";
import { mapWithConcurrency } from "#server/utils/mapWithConcurrency";
import { useApi } from "#server/utils/shared";
import { avatarURL } from "#shared/utils/discord";
import { VerificationTrustLevels, parseVerificationRequestError } from "#shared/utils/verification";

/** What goes wrong when a moderator asks for something from the queue, to answer with. */
export type VerificationQueueErrorCode = "unknown" | "notWaiting";

export class VerificationQueueError extends Error {
	public constructor(public readonly code: VerificationQueueErrorCode) {
		super(`Verification queue error: ${code}`);
	}
}

/** How many users who left the guild are read from Discord at once. */
const USER_CONCURRENCY = 5;

type MemberUser = Pick<APIUser, "id" | "username" | "global_name" | "avatar">;

function toMember(
	user: MemberUser,
	nick: string | null | undefined = null,
): VerificationQueueMember {
	return {
		id: user.id,
		username: user.username,
		displayName: nick ?? user.global_name ?? user.username,
		avatarUrl: user.avatar === null ? null : avatarURL(user),
	};
}

function fromGuildMember(member: APIGuildMember): VerificationQueueMember {
	return toMember(member.user, member.nick);
}

/**
 * Who the members of a page are. A member the queue removed (kicked, banned,
 * left) is no member of the guild anymore, so the user is asked for after the
 * member, and one Discord does not know reads as `Unknown User`.
 */
async function resolveQueueMembers(
	guildId: Snowflake,
	userIds: readonly Snowflake[],
): Promise<Map<Snowflake, VerificationQueueMember>> {
	const unique = [...new Set(userIds)];
	const members = await resolveGuildMembers(guildId, unique);
	const resolved = new Map<Snowflake, VerificationQueueMember>(
		Array.from(members, ([id, member]) => [id, fromGuildMember(member)]),
	);

	const missing = unique.filter((id) => !resolved.has(id));
	const users = await mapWithConcurrency(missing, USER_CONCURRENCY, async (id) => {
		try {
			return toMember(await useApi().users.get(id));
		} catch {
			return fromGuildMember(fallbackMember(id));
		}
	});
	for (const user of users) resolved.set(user.id, user);
	return resolved;
}

function toTrust(value: number | null): VerificationTrust | null {
	return (VerificationTrustLevels as readonly number[]).includes(value ?? -1)
		? (value as VerificationTrust)
		: null;
}

function toEntry(
	row: VerificationMemberRecord,
	members: ReadonlyMap<Snowflake, VerificationQueueMember>,
): VerificationQueueEntry {
	const memberOf = (id: Snowflake) => members.get(id) ?? fromGuildMember(fallbackMember(id));
	return {
		id: row.id,
		member: memberOf(row.userId),
		flagged: row.flagged,
		ruleId: row.ruleId,
		ruleName: row.ruleName,
		stageName: row.stageName,
		status: row.status,
		resolution: row.resolution,
		moderator: row.moderatorId === null ? null : memberOf(row.moderatorId),
		caseId: row.caseId,
		accountCreatedAt: row.accountCreatedAt,
		defaultAvatar: row.defaultAvatar,
		generatedName: row.generatedName,
		trust: toTrust(row.trust),
		linkedAccounts: row.linkedAccounts,
		createdAt: row.createdAt,
		expiresAt: row.expiresAt,
		resolvedAt: row.resolvedAt,
	};
}

/**
 * A page of the queue of a guild, with its members, the counts of
 * the last 7 days and how many members wait now.
 */
export async function readVerificationQueue(input: {
	guildId: Snowflake;
	status: VerificationQueueFilter;
	cursor?: string | undefined;
	now?: number;
}): Promise<VerificationQueuePage> {
	const { guildId, status, cursor, now = Date.now() } = input;
	const [page, { counts, waiting }] = await Promise.all([
		fetchVerificationMemberPage(db.orm, guildId, { status, cursor, now }),
		countVerificationMembers(db.orm, guildId, now),
	]);

	const members = await resolveQueueMembers(
		guildId,
		page.rows.flatMap((row) =>
			row.moderatorId === null ? [row.userId] : [row.userId, row.moderatorId],
		),
	);
	return {
		entries: page.rows.map((row) => toEntry(row, members)),
		nextCursor: page.nextCursor,
		counts,
		waiting,
	};
}

/**
 * Asks the bot to let in or to kick a member who waits: a request row,
 * announced in the transaction that writes it. The bot acts, so the answer is
 * only that the request was made; see {@linkcode readVerificationRequestState}
 * for how it went.
 *
 * @param input.moderatorId The moderator's Discord ID (never the session's user ID).
 * @returns The ID of the request, and the member it is about.
 * @throws {@linkcode VerificationQueueError} When the row is not the guild's, or
 * the member does not wait anymore.
 */
export async function requestVerificationModeratorAction(input: {
	guildId: Snowflake;
	moderatorId: Snowflake;
	body: VerificationModeratorRequestBody;
}): Promise<{ requestId: string; userId: Snowflake }> {
	const { guildId, moderatorId, body } = input;
	const row = await fetchVerificationMemberRow(db.orm, guildId, body.memberRowId);
	if (row === null) throw new VerificationQueueError("unknown");
	if (row.status !== "Waiting") throw new VerificationQueueError("notWaiting");

	const target = { guildId, userId: row.userId, memberRowId: row.id, moderatorId };
	const requestId = await submitVerificationRequest(
		body.kind === "Verify"
			? { kind: "Verify", ...target }
			: { kind: "Kick", ...target, reason: body.reason?.trim() || null },
	);
	return { requestId, userId: row.userId };
}

/**
 * Where a request is: done or not, and why the bot could not do it.
 *
 * @param scope `userId` reads only the requests that member made, for the verification page.
 * @returns The state, `null` when the request is not one of the guild (for the scope).
 */
export async function readVerificationRequestState(
	guildId: Snowflake,
	requestId: string,
	scope: { userId?: Snowflake } = {},
): Promise<VerificationRequestState | null> {
	const request = await fetchVerificationRequestRow(db.orm, guildId, requestId, scope);
	if (request === null) return null;

	return {
		id: request.id,
		kind: request.kind,
		processed: request.processed,
		error: request.error === null ? null : parseVerificationRequestError(request.error),
	};
}

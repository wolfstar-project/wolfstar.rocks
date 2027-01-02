import type { Database } from "#server/database/prisma";
import type { VerificationRequestKind } from "#shared/utils/verification";
import type { Snowflake } from "discord-api-types/v10";
import { db } from "#server/database/prisma";
import { isRowId } from "#server/database/settings/ids";

type Orm = Database["orm"];
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * The Postgres channel the bot listens on to learn that the website made a
 * request of the verification; its payload is the ID of the `VerificationRequest` row.
 */
export const VERIFICATION_REQUEST_CHANNEL = "verification_request";

/**
 * A request for the bot, as the website writes it. The bot's
 * `parseVerificationRequest()` trusts nothing in it: `Trust` needs the member,
 * their row, its stage, the trust and the linked accounts; `Captcha` the
 * member, their row and its stage; `Verify` and `Kick` the member and the
 * moderator. The `PostMessage` the bot knows too is never written: the
 * dashboard posts the message itself.
 */
export type VerificationRequestData =
	| {
			kind: "Trust";
			guildId: Snowflake;
			userId: Snowflake;
			memberRowId: string;
			stageId: string;
			trust: number;
			linkedAccounts: number;
	  }
	| {
			kind: "Captcha";
			guildId: Snowflake;
			userId: Snowflake;
			memberRowId: string;
			stageId: string;
	  }
	| {
			kind: "Verify";
			guildId: Snowflake;
			userId: Snowflake;
			memberRowId: string;
			moderatorId: Snowflake;
	  }
	| {
			kind: "Kick";
			guildId: Snowflake;
			userId: Snowflake;
			memberRowId: string;
			moderatorId: Snowflake;
			reason: string | null;
	  };

function toColumns(data: VerificationRequestData) {
	const base = {
		guildId: BigInt(data.guildId),
		kind: data.kind,
		userId: BigInt(data.userId),
		memberRowId: BigInt(data.memberRowId),
	};
	switch (data.kind) {
		case "Trust":
			return {
				...base,
				stageId: BigInt(data.stageId),
				trust: data.trust,
				linkedAccounts: data.linkedAccounts,
			};
		case "Captcha":
			return { ...base, stageId: BigInt(data.stageId) };
		case "Verify":
			return { ...base, moderatorId: BigInt(data.moderatorId) };
		case "Kick":
			return { ...base, moderatorId: BigInt(data.moderatorId), reason: data.reason };
	}
}

/**
 * Writes a request for the bot. It belongs in the transaction that also
 * announces it (see {@linkcode notifyVerificationRequest}).
 *
 * @returns The ID of the request.
 */
export async function insertVerificationRequest(
	orm: Orm,
	data: VerificationRequestData,
): Promise<string> {
	const row = await orm.public.VerificationRequest.create(toColumns(data));
	return String(row.id);
}

/**
 * Tells the bot a request waits for it. Run inside the transaction that
 * writes the request: Postgres delivers a notification only when that
 * transaction commits, so the bot never hears of a request that was rolled
 * back. The payload is the ID alone.
 */
export async function notifyVerificationRequest(
	tx: Pick<Transaction, "execute">,
	requestId: string,
): Promise<void> {
	await tx.execute(
		db.raw.sql`SELECT pg_notify(${VERIFICATION_REQUEST_CHANNEL}, ${requestId})`
			.affectedCount()
			.build(),
	);
}

/**
 * Writes a request and announces it, in one transaction.
 * @returns The ID of the request.
 */
export function submitVerificationRequest(data: VerificationRequestData): Promise<string> {
	return db.transaction(async (tx) => {
		const id = await insertVerificationRequest(tx.orm, data);
		await notifyVerificationRequest(tx, id);
		return id;
	});
}

/** What the website reads of a request to tell where it is. */
export interface VerificationRequestRecord {
	id: string;
	kind: VerificationRequestKind;
	userId: Snowflake | null;
	/** Whether the bot has done it, or could not. */
	processed: boolean;
	/** Why the bot could not do it, as `<code>: <detail>`; `null` when it did. */
	error: string | null;
}

/** The requests a member makes of their own, from the verification page. */
const MEMBER_REQUEST_KINDS: ReadonlySet<VerificationRequestKind> = new Set(["Trust", "Captcha"]);

/**
 * Reads a request of a guild by its ID. With `scope.userId`, only a `Trust` or
 * a `Captcha` of that member is read: the member's page never sees a
 * moderator's request, nor another member's.
 *
 * @returns The request, `null` when the guild has none with that ID for the
 * scope, or the ID is not one.
 */
export async function fetchVerificationRequestRow(
	orm: Orm,
	guildId: Snowflake,
	requestId: string,
	scope: { userId?: Snowflake } = {},
): Promise<VerificationRequestRecord | null> {
	if (!isRowId(requestId)) return null;

	const row = await orm.public.VerificationRequest.first({
		id: BigInt(requestId),
		guildId: BigInt(guildId),
		...(scope.userId === undefined ? {} : { userId: BigInt(scope.userId) }),
	});
	if (row === null) return null;
	if (scope.userId !== undefined && !MEMBER_REQUEST_KINDS.has(row.kind)) return null;

	return {
		id: String(row.id),
		kind: row.kind,
		userId: row.userId === null ? null : String(row.userId),
		processed: row.processedAt !== null,
		error: row.error,
	};
}

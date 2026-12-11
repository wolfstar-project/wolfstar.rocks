import type { DatabaseTransaction } from "#server/database/settings/storage";
import type { Snowflake } from "discord-api-types/v10";
import { db, type Database } from "#server/database/prisma";
import {
	fetchAntiNukeImmuneUsers,
	fetchAntiNukePolicies,
	removeAntiNukePolicy,
	upsertAntiNukePolicy,
} from "#server/database/settings/antinuke/storage";
import { notifyGuildSettingsUpdate } from "#server/database/settings/notify";
import { createKeyedLock } from "#server/utils/keyed-lock";
import { antiNukeErrors } from "#shared/errors";
import {
	getAntiNukeWriteDenial,
	type AntiNukeCategory,
	type AntiNukePolicy,
	type AntiNukePolicyData,
	type AntiNukeWriteDenial,
} from "#shared/utils/anti-nuke";

// Arbitrary, only different from the keys other code locks on (1_635_086_445
// to 1_635_086_451 are taken).
const ANTI_NUKE_LOCK_NAMESPACE = 1_635_086_452;
const LOCK_KEY_RANGE = 2_147_483_647n;
const withKeyLock = createKeyedLock();

/**
 * The key a policy write tells the bot about. It starts with `antiNuke` as the
 * bot's settings keys do, so the bot drops the cache of the Anti-Nuke (the
 * policies are cached with its settings): the key names no column, as
 * `autoDelete` names none.
 */
const ANTI_NUKE_POLICIES_KEY = "antiNukePolicies";

type Orm = Database["orm"];

/** The refusal of a write, as the catalog throws it. */
function antiNukeDenialError(denial: AntiNukeWriteDenial) {
	return denial === "notTrusted" ? antiNukeErrors.NOT_TRUSTED() : antiNukeErrors.OWNER_ONLY();
}

/**
 * Takes the lock every write of the Anti-Nuke of a guild runs under, in the
 * write's own transaction: the transaction-scoped advisory lock orders the
 * writes of the instances of the dashboard, which the queue of one process and
 * the lock of a Worker's isolate cannot. A write of the settings that changes
 * an Anti-Nuke key takes it too (`assertAntiNukeWriteAllowed`), so the trust
 * of a write is read after any write that could change it has committed.
 */
async function lockAntiNuke(tx: DatabaseTransaction, guildId: Snowflake): Promise<void> {
	// Two guilds that share a key only wait for each other; nothing breaks.
	const guildKey = Number(BigInt(guildId) % LOCK_KEY_RANGE);
	await tx.execute(
		db.raw.sql`SELECT pg_advisory_xact_lock(${ANTI_NUKE_LOCK_NAMESPACE}, ${guildKey})`
			.affectedCount()
			.build(),
	);
}

/**
 * The check of a settings write that changes a key of the Anti-Nuke: it runs
 * first in the write's transaction, under the Anti-Nuke's lock, and refuses
 * with 403 `antinuke.NOT_TRUSTED` or `antinuke.OWNER_ONLY` as the bot's own
 * routes do. The immune users are read here, from the table, and not from the
 * settings the page was loaded with: a user the owner removed meanwhile does not
 * pass.
 *
 * @param keys The keys of the settings the write changes.
 * @param ownerId The owner of the server.
 * @param userId Who writes.
 * @returns The `check` argument of `Transaction.submit()`, or `null` when no key is the Anti-Nuke's.
 */
export function antiNukeWriteCheck(
	guildId: Snowflake,
	keys: readonly string[],
	ownerId: string | null,
	userId: string,
): ((tx: DatabaseTransaction) => Promise<void>) | null {
	if (!keys.some((key) => key.startsWith("antiNuke"))) return null;

	return async (tx) => {
		await lockAntiNuke(tx, guildId);
		const antiNukeImmuneUsers = await fetchAntiNukeImmuneUsers(tx.orm, guildId);
		const denial = getAntiNukeWriteDenial(keys, { antiNukeImmuneUsers }, ownerId, userId);
		if (denial !== null) throw antiNukeDenialError(denial);
	};
}

/** What a write changed: the policy as it was, `null` for a default, and as it is, `null` once restored. */
export interface AntiNukePolicyChange {
	before: AntiNukePolicy | null;
	after: AntiNukePolicy | null;
}

/**
 * Runs the write of a policy for a guild, in a transaction that holds the
 * Anti-Nuke's lock, and checks first that who writes may: the owner and the
 * immune users, read under the lock. The bot is told in the same transaction.
 */
function writeAntiNukePolicies<T>(
	guildId: Snowflake,
	who: { ownerId: string | null; userId: string },
	callback: (orm: Orm) => Promise<T>,
): Promise<T> {
	return withKeyLock(`antiNuke:${guildId}`, () =>
		db.transaction(async (tx) => {
			await lockAntiNuke(tx, guildId);
			const antiNukeImmuneUsers = await fetchAntiNukeImmuneUsers(tx.orm, guildId);
			const denial = getAntiNukeWriteDenial(
				[ANTI_NUKE_POLICIES_KEY],
				{ antiNukeImmuneUsers },
				who.ownerId,
				who.userId,
			);
			if (denial !== null) throw antiNukeDenialError(denial);

			const result = await callback(tx.orm);
			// The bot caches the policies: it reloads them on this, once committed.
			await notifyGuildSettingsUpdate(tx, guildId, [ANTI_NUKE_POLICIES_KEY]);
			return result;
		}),
	);
}

/** Reads the policies a guild set. */
export function readAntiNukePolicies(guildId: Snowflake): Promise<AntiNukePolicy[]> {
	return fetchAntiNukePolicies(db.orm, guildId);
}

/** Sets the policy of a category, a new one or the one it has. */
export function setAntiNukePolicy(
	guildId: Snowflake,
	who: { ownerId: string | null; userId: string },
	category: AntiNukeCategory,
	data: AntiNukePolicyData,
): Promise<AntiNukePolicyChange> {
	return writeAntiNukePolicies(guildId, who, async (orm) => {
		const before =
			(await fetchAntiNukePolicies(orm, guildId)).find(
				(policy) => policy.category === category,
			) ?? null;
		const after = await upsertAntiNukePolicy(orm, guildId, category, data);
		return { after, before };
	});
}

/**
 * Puts the default of a category back: deletes its row.
 *
 * @throws The `antinuke.UNKNOWN_POLICY` error when the category has no row.
 */
export function restoreAntiNukePolicy(
	guildId: Snowflake,
	who: { ownerId: string | null; userId: string },
	category: AntiNukeCategory,
): Promise<AntiNukePolicyChange> {
	return writeAntiNukePolicies(guildId, who, async (orm) => {
		const before =
			(await fetchAntiNukePolicies(orm, guildId)).find(
				(policy) => policy.category === category,
			) ?? null;
		if (!before || !(await removeAntiNukePolicy(orm, guildId, category))) {
			throw antiNukeErrors.UNKNOWN_POLICY();
		}
		return { after: null, before };
	});
}

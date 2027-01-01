import type { Snowflake } from "discord-api-types/v10";
import { db, type Database } from "#server/database/prisma";
import { notifyGuildSettingsUpdate } from "#server/database/settings/notify";
import {
	fetchVerificationRuleRows,
	insertVerificationRule,
	patchVerificationRule,
	removeVerificationRule,
} from "#server/database/settings/verification/rules";
import { VERIFICATION_NOTIFY_KEY } from "#server/database/settings/verification/store";
import { createKeyedLock } from "#server/utils/keyed-lock";
import {
	MaximumVerificationRules,
	validateVerificationRule,
	type VerificationRule,
	type VerificationRuleInput,
	type VerificationRuleProblem,
} from "#shared/utils/verification";

/** What goes wrong when a rule is created, edited or deleted, to translate for whoever asked. */
export type VerificationRuleErrorCode = "limit" | "nameTaken" | "unknown" | "invalid";

export class VerificationRuleError extends Error {
	public constructor(
		public readonly code: VerificationRuleErrorCode,
		/** Why the rule is refused, for `invalid`. */
		public readonly problem: VerificationRuleProblem | null = null,
	) {
		super(`Verification rule error: ${code}${problem === null ? "" : ` (${problem})`}`);
	}
}

/** Reads the rules of the verification of a guild, oldest first. */
export function readVerificationRules(guildId: Snowflake): Promise<VerificationRule[]> {
	return fetchVerificationRuleRows(db.orm, guildId);
}

type Orm = Database["orm"];

const withGuildLock = createKeyedLock<Snowflake>();

// First key of the advisory lock the rule writes of a guild run under; the
// second is derived from the guild. Arbitrary, and only has to differ from the
// keys other code locks on (1_635_086_445 to 1_635_086_449 are taken).
const RULES_LOCK_NAMESPACE = 1_635_086_450;
const RULES_LOCK_KEY_RANGE = 2_147_483_647n;

/**
 * Runs the writes of a guild one after the other, each on the rules the
 * database has at that time, so the limit and the names are checked against
 * what is there: the queue orders the writes of this process, the
 * transaction-scoped advisory lock orders them across the other instances.
 *
 * The bot caches the rules per process: it is told inside the transaction, so
 * it reads the change only once it is committed.
 */
function writeVerificationRules<T>(
	guildId: Snowflake,
	callback: (rules: readonly VerificationRule[], orm: Orm) => Promise<T>,
): Promise<T> {
	return withGuildLock(guildId, () => {
		const guildKey = Number(BigInt(guildId) % RULES_LOCK_KEY_RANGE);
		return db.transaction(async (tx) => {
			await tx.execute(
				db.raw.sql`SELECT pg_advisory_xact_lock(${RULES_LOCK_NAMESPACE}, ${guildKey})`
					.affectedCount()
					.build(),
			);
			const result = await callback(await fetchVerificationRuleRows(tx.orm, guildId), tx.orm);
			await notifyGuildSettingsUpdate(tx, guildId, [VERIFICATION_NOTIFY_KEY]);
			return result;
		});
	});
}

/**
 * The name of the index made by hand that keeps the names of the rules of a
 * guild unique whatever their case (`20270101T1120_add_verification`). It
 * catches what {@linkcode assertNameFree} cannot: two processes creating the
 * same name at once.
 */
const UNIQUE_NAME_INDEX = "GuildVerificationRule_guild_id_lower_name_key";

function isUniqueNameError(error: unknown) {
	for (let current = error; current instanceof Error; current = current.cause) {
		if (
			current.message.includes(UNIQUE_NAME_INDEX) ||
			(current as { constraint?: unknown }).constraint === UNIQUE_NAME_INDEX
		) {
			return true;
		}
	}
	return false;
}

function rethrowNameTaken(error: unknown): never {
	throw isUniqueNameError(error) ? new VerificationRuleError("nameTaken") : error;
}

function assertNameFree(rules: readonly VerificationRule[], name: string, ignoreId: string | null) {
	const lower = name.toLowerCase();
	if (rules.some((rule) => rule.id !== ignoreId && rule.name.toLowerCase() === lower)) {
		throw new VerificationRuleError("nameTaken");
	}
}

/** Refuses a rule the bot could not run, with the problem the editor shows for it. */
function assertValid(input: VerificationRuleInput) {
	const problem = validateVerificationRule(input);
	if (problem !== null) throw new VerificationRuleError("invalid", problem);
}

/**
 * Creates a rule for a guild, after the ones it has.
 * @throws {@linkcode VerificationRuleError} When the guild has the most rules it
 * can have, the rule is invalid, or its name is taken whatever its case.
 */
export async function createVerificationRule(
	guildId: Snowflake,
	input: VerificationRuleInput,
): Promise<VerificationRule> {
	assertValid(input);
	return writeVerificationRules(guildId, async (rules, orm) => {
		if (rules.length >= MaximumVerificationRules) throw new VerificationRuleError("limit");
		assertNameFree(rules, input.name, null);
		return insertVerificationRule(orm, guildId, input).catch(rethrowNameTaken);
	});
}

export interface VerificationRuleChange {
	/** The rule as the database had it when the write ran. */
	before: VerificationRule;
	/** The rule after the change. */
	after: VerificationRule;
	/** The fields that changed, empty when nothing did. */
	changed: (keyof VerificationRuleInput)[];
}

/**
 * Edits a rule of a guild. The fields that are given are merged into the rule
 * as the database has it inside the write queue, and the rule they make is
 * checked whole.
 * @throws {@linkcode VerificationRuleError} When the rule does not exist, the
 * rule it would become is invalid, or the new name is taken.
 */
export function updateVerificationRule(
	guildId: Snowflake,
	ruleId: string,
	patch: Partial<VerificationRuleInput>,
): Promise<VerificationRuleChange> {
	return writeVerificationRules(guildId, async (rules, orm) => {
		const rule = rules.find((entry) => entry.id === ruleId);
		if (!rule) throw new VerificationRuleError("unknown");

		const changed = (Object.keys(patch) as (keyof VerificationRuleInput)[]).filter(
			(key) => patch[key] !== undefined && patch[key] !== rule[key],
		);
		if (changed.length === 0) return { before: rule, after: rule, changed };

		const data = Object.fromEntries(
			changed.map((key) => [key, patch[key]]),
		) as Partial<VerificationRuleInput>;
		const after: VerificationRule = { ...rule, ...data };
		assertValid(after);
		if (changed.includes("name")) assertNameFree(rules, after.name, ruleId);

		const found = await patchVerificationRule(orm, guildId, ruleId, data).catch(
			rethrowNameTaken,
		);
		if (!found) throw new VerificationRuleError("unknown");

		return { before: rule, after, changed };
	});
}

/**
 * Deletes a rule of a guild.
 * @returns The rule that was deleted.
 * @throws {@linkcode VerificationRuleError} When the rule does not exist.
 */
export function deleteVerificationRule(
	guildId: Snowflake,
	ruleId: string,
): Promise<VerificationRule> {
	return writeVerificationRules(guildId, async (rules, orm) => {
		const rule = rules.find((entry) => entry.id === ruleId);
		if (!rule || !(await removeVerificationRule(orm, guildId, ruleId))) {
			throw new VerificationRuleError("unknown");
		}
		return rule;
	});
}

import type { Database, Models } from "#server/database/prisma";
import type { VerificationRule, VerificationRuleInput } from "#shared/utils/verification";
import type { Snowflake } from "discord-api-types/v10";
import { isRowId } from "#server/database/settings/ids";
import { timestampStringToDate } from "#server/utils/timestamp-string";

type Orm = Database["orm"];
type RuleRow = Omit<Models.public_GuildVerificationRule, "guild">;

function toSnowflake(value: bigint | null): Snowflake | null {
	return value === null ? null : String(value);
}

function toBigInt(value: Snowflake | null): bigint | null {
	return value === null ? null : BigInt(value);
}

/** A rule as the dashboard reads it, from its row. */
function toVerificationRule(row: RuleRow): VerificationRule {
	return {
		id: String(row.id),
		name: row.name,
		enabled: row.enabled,
		accountAgeMax: row.accountAgeMax,
		defaultAvatar: row.defaultAvatar,
		generatedName: row.generatedName,
		nameContains: row.nameContains,
		unverifiedBot: row.unverifiedBot,
		verify: row.verify,
		roleId: toSnowflake(row.roleId),
		directMessage: row.directMessage,
		alertChannelId: toSnowflake(row.alertChannelId),
		hardAction: row.hardAction,
		createdAt: timestampStringToDate(row.createdAt).getTime(),
	};
}

/** The columns of the fields of a rule that are given, the IDs as `bigint`. */
function toColumns(data: Partial<VerificationRuleInput>) {
	const { roleId, alertChannelId, ...rest } = data;
	return {
		...rest,
		...(roleId === undefined ? {} : { roleId: toBigInt(roleId) }),
		...(alertChannelId === undefined ? {} : { alertChannelId: toBigInt(alertChannelId) }),
	};
}

/**
 * Reads the rules of the verification of a guild, oldest first.
 *
 * Mirrors `fetchVerificationRules()` of `projects/database/src/settings/verification/storage.ts`
 * in the bot.
 *
 * @param orm The ORM surface to read through, `db.orm` or a transaction's `tx.orm`.
 * @param guildId The guild's ID.
 */
export async function fetchVerificationRuleRows(
	orm: Orm,
	guildId: Snowflake,
): Promise<VerificationRule[]> {
	const rows = await orm.public.GuildVerificationRule.where({ guildId: BigInt(guildId) }).all();
	return rows
		.map((row) => toVerificationRule(row))
		.toSorted((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
}

/**
 * Reads a rule of a guild by its ID.
 * @returns The rule, `null` when the guild has none with that ID, or the ID is not one.
 */
export async function fetchVerificationRuleRow(
	orm: Orm,
	guildId: Snowflake,
	ruleId: string,
): Promise<VerificationRule | null> {
	if (!isRowId(ruleId)) return null;

	const row = await orm.public.GuildVerificationRule.first({
		id: BigInt(ruleId),
		guildId: BigInt(guildId),
	});
	return row === null ? null : toVerificationRule(row);
}

/**
 * Creates a rule, and the `Guild` row it references when the guild has none
 * yet. The two writes belong together, so `orm` is a transaction's `tx.orm`.
 *
 * @param orm The transaction to write through.
 * @param guildId The guild's ID.
 * @param data The rule.
 * @param language The language a `Guild` row is created with.
 */
export async function insertVerificationRule(
	orm: Orm,
	guildId: Snowflake,
	data: VerificationRuleInput,
	language = "en-US",
): Promise<VerificationRule> {
	const id = BigInt(guildId);
	await orm.public.Guild.upsert({ create: { id, language }, update: { id } });
	const row = await orm.public.GuildVerificationRule.create({
		guildId: id,
		name: data.name,
		enabled: data.enabled,
		accountAgeMax: data.accountAgeMax,
		defaultAvatar: data.defaultAvatar,
		generatedName: data.generatedName,
		nameContains: data.nameContains,
		unverifiedBot: data.unverifiedBot,
		verify: data.verify,
		roleId: toBigInt(data.roleId),
		directMessage: data.directMessage,
		alertChannelId: toBigInt(data.alertChannelId),
		hardAction: data.hardAction,
	});
	return toVerificationRule(row);
}

/**
 * Edits a rule of a guild.
 * @param orm The ORM surface to write through.
 * @param guildId The guild's ID, so a rule of another guild is never edited.
 * @param ruleId The rule's ID.
 * @param data What changes.
 * @returns Whether the rule existed: `false` as well for an ID that is not one.
 */
export async function patchVerificationRule(
	orm: Orm,
	guildId: Snowflake,
	ruleId: string,
	data: Partial<VerificationRuleInput>,
): Promise<boolean> {
	if (!isRowId(ruleId)) return false;

	const count = await orm.public.GuildVerificationRule.where({
		id: BigInt(ruleId),
		guildId: BigInt(guildId),
	}).updateAndCount(toColumns(data));
	return Number(count) > 0;
}

/**
 * Deletes a rule of a guild. The rows of the queue it stopped keep its name,
 * and lose the rule (`ON DELETE SET NULL`).
 * @returns Whether the rule existed.
 */
export async function removeVerificationRule(
	orm: Orm,
	guildId: Snowflake,
	ruleId: string,
): Promise<boolean> {
	if (!isRowId(ruleId)) return false;

	const count = await orm.public.GuildVerificationRule.where({
		id: BigInt(ruleId),
		guildId: BigInt(guildId),
	}).deleteAndCount();
	return Number(count) > 0;
}

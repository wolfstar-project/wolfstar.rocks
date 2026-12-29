import type { Database, Models } from "#server/database/prisma";
import type { Snowflake } from "discord-api-types/v10";
import { isRowId } from "#server/database/settings/ids";
import { withoutNulls } from "#server/database/settings/lists";
import { timestampStringToUtcIso } from "#server/utils/timestamp-string";
import {
	readAntiNukeIncidentEntries,
	type AntiNukeCategory,
	type AntiNukeIncidentView,
	type AntiNukePolicy,
	type AntiNukePolicyData,
} from "#shared/utils/anti-nuke";

/*
 * Mirrors `projects/database/src/settings/antinuke/storage.ts` in the bot. The
 * dashboard writes the policies; the incidents are the bot's, and only read here.
 */

type Orm = Database["orm"];
type PolicyRow = Omit<Models.public_GuildAntiNukePolicy, "guild">;
type IncidentRow = Omit<Models.public_AntiNukeIncident, "guild">;

function toPolicy(row: PolicyRow): AntiNukePolicy {
	return {
		category: row.category,
		duration: row.duration,
		enabled: row.enabled,
		punishment: row.punishment,
		threshold: row.threshold,
		window: row.window,
	};
}

function toSnowflake(value: bigint | null): string | null {
	return value === null ? null : String(value);
}

function toIncident(row: IncidentRow): AntiNukeIncidentView {
	return {
		actionCount: row.actionCount,
		caseId: row.caseId,
		category: row.category,
		createdAt: timestampStringToUtcIso(row.createdAt),
		detail: row.detail,
		entries: readAntiNukeIncidentEntries(row.entries),
		executorId: String(row.executorId),
		id: String(row.id),
		outcome: row.outcome,
		punishment: row.punishment,
		resolution: row.resolution,
		resolvedAt: row.resolvedAt === null ? null : timestampStringToUtcIso(row.resolvedAt),
		resolvedBy: toSnowflake(row.resolvedBy),
		takenRoles: withoutNulls(row.takenRoles).map(String),
	};
}

/** Reads the policies a guild set, one per category at most: a category with none uses its default. */
export async function fetchAntiNukePolicies(
	orm: Orm,
	guildId: Snowflake,
): Promise<AntiNukePolicy[]> {
	const rows = await orm.public.GuildAntiNukePolicy.where({ guildId: BigInt(guildId) }).all();
	return rows.map((row) => toPolicy(row));
}

/**
 * Writes the policy of a category of a guild, in place of the one it had, and
 * creates the `Guild` row it references when the guild has none yet. `orm` is a
 * transaction's `tx.orm`, so the writes belong together.
 *
 * @param language The language a `Guild` row is created with.
 */
export async function upsertAntiNukePolicy(
	orm: Orm,
	guildId: Snowflake,
	category: AntiNukeCategory,
	data: AntiNukePolicyData,
	language = "en-US",
): Promise<AntiNukePolicy> {
	const id = BigInt(guildId);
	// The duration belongs to a timeout alone, as the bot's own write keeps it.
	const columns = {
		duration: data.punishment === "Timeout" ? data.duration : null,
		enabled: data.enabled,
		punishment: data.punishment,
		threshold: data.threshold,
		window: data.window,
	};

	await orm.public.Guild.upsert({ create: { id, language }, update: { id } });
	const policies = orm.public.GuildAntiNukePolicy;
	const count = await policies.where({ category, guildId: id }).updateAndCount(columns);
	if (Number(count) === 0) await policies.create({ category, guildId: id, ...columns });

	const row = await policies.first({ category, guildId: id });
	if (!row) throw new Error(`The Anti-Nuke policy of ${category} was not written`);
	return toPolicy(row);
}

/**
 * Deletes the policy of a category of a guild, which then uses the default of
 * the bot.
 *
 * @returns Whether the guild had one.
 */
export async function removeAntiNukePolicy(
	orm: Orm,
	guildId: Snowflake,
	category: AntiNukeCategory,
): Promise<boolean> {
	const count = await orm.public.GuildAntiNukePolicy.where({
		category,
		guildId: BigInt(guildId),
	}).deleteAndCount();
	return Number(count) > 0;
}

/**
 * Reads the users who are immune to the Anti-Nuke of a guild, from the table
 * and not from the cached settings: the trust of a write is decided on what the
 * database holds under the lock of the write.
 */
export async function fetchAntiNukeImmuneUsers(orm: Orm, guildId: Snowflake): Promise<string[]> {
	const row = await orm.public.GuildAntiNuke.first({ id: BigInt(guildId) });
	return row ? withoutNulls(row.immuneUsers).map(String) : [];
}

/**
 * Reads a page of the incidents of a guild, the newest first.
 *
 * @param before The ID of the last incident of the page before: only older ones are read.
 * @param limit How many incidents a page has.
 * @returns The incidents, and the `before` of the next page: `null` on the last one.
 */
export async function fetchAntiNukeIncidentPage(
	orm: Orm,
	guildId: Snowflake,
	options: { before?: string | undefined; limit: number },
): Promise<{ incidents: AntiNukeIncidentView[]; nextBefore: string | null }> {
	const { before, limit } = options;
	if (before !== undefined && !isRowId(before)) return { incidents: [], nextBefore: null };

	let query = orm.public.AntiNukeIncident.where({ guildId: BigInt(guildId) });
	if (before !== undefined) query = query.where((row) => row.id.lt(BigInt(before)));
	const rows = await query
		.orderBy((row) => row.id.desc())
		// One more than the page, to know whether another page follows:
		.limit(limit + 1)
		.all();

	const incidents = rows.slice(0, limit).map((row) => toIncident(row));
	const last = incidents.at(-1);
	return { incidents, nextBefore: rows.length > limit && last ? last.id : null };
}

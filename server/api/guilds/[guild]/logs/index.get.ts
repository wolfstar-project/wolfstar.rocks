import type { DashboardAuditEntry } from "#shared/types/audit-log";
import { db } from "#server/database/prisma";
import { patchToChanges } from "#server/utils/audit/patch-to-changes";
import { fallbackMember, resolveGuildMembers } from "#server/utils/audit/resolve-members";
import { getGuild, getCurrentMember, canManage } from "#server/utils/discord/index";
import { containsPattern } from "#server/utils/like-pattern";
import { getGuildParam } from "#server/utils/shared";
import { asTimestampString, timestampStringToUtcIso } from "#server/utils/timestamp-string";
import { defineWrappedCachedResponseHandler } from "#server/utils/wrappedEventHandler";
import { DASHBOARD_AUDIT_ACTIONS } from "#shared/audit/actions";
import { DashboardActivityQuerySchema } from "#shared/schemas";
import { createError, useLogger } from "evlog";
import { defineRouteMeta } from "nitro";
import { getValidatedQuery, getRequestURL } from "nuxt/server";
import { parse } from "valibot";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildLogs",
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{ name: "guild", in: "path", required: true, schema: { type: "string" } },
			{
				name: "limit",
				in: "query",
				required: false,
				schema: { default: 10, type: "integer" },
			},
			{
				name: "offset",
				in: "query",
				required: false,
				schema: { default: 0, type: "integer" },
			},
			{
				name: "actorId",
				in: "query",
				required: false,
				schema: { type: "string", maxLength: 20 },
			},
			{
				name: "from",
				in: "query",
				required: false,
				schema: { type: "string", maxLength: 40 },
			},
			{ name: "to", in: "query", required: false, schema: { type: "string", maxLength: 40 } },
			{ name: "q", in: "query", required: false, schema: { type: "string", maxLength: 200 } },
		],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								entries: { type: "array", items: { type: "object" } },
								total: { type: "number" },
							},
						},
					},
				},
			},
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"404": { description: "Not Found" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

export default defineWrappedCachedResponseHandler(
	async (event) => {
		const log = useLogger(event);

		const guildId = getGuildParam(event);
		log.set({ guild: { id: guildId } });

		// Authorization runs in the `authorize` hook on every request; the
		// cached resolver only needs the guild for data assembly.
		const guild = await getGuild(guildId);
		if (!guild) {
			throw createError({ message: "Guild not found", status: 404 });
		}

		const { limit, offset, actorId, from, to, q } = await getValidatedQuery(event, (body) =>
			parse(DashboardActivityQuerySchema, body),
		);

		// One filtered collection, reused by the page query and the count: chaining
		// returns a new collection each time, so neither terminal disturbs the other.
		let filtered = db.orm.public.AuditEvent.where((row) =>
			row.tenantId.eq(BigInt(guild.id)),
		).where((row) => row.action.in([...DASHBOARD_AUDIT_ACTIONS]));
		if (actorId) filtered = filtered.where((row) => row.actorId.eq(BigInt(actorId)));
		if (from) filtered = filtered.where((row) => row.timestamp.gte(asTimestampString(from)));
		if (to) filtered = filtered.where((row) => row.timestamp.lte(asTimestampString(to)));
		if (q) filtered = filtered.where((row) => row.reason.ilike(containsPattern(q)));

		const [rows, { total }] = await Promise.all([
			filtered
				.orderBy((row) => row.timestamp.desc())
				.limit(limit)
				.offset(offset)
				.all(),
			filtered.aggregate((aggregate) => ({ total: aggregate.count() })),
		]);

		const memberMap = await resolveGuildMembers(
			guild.id,
			rows.map((row) => String(row.actorId)),
		);

		const entries: DashboardAuditEntry[] = rows.map((row) => ({
			id: row.hash,
			guildId: row.tenantId === null ? guild.id : String(row.tenantId),
			action: row.action as DashboardAuditEntry["action"],
			outcome: row.outcome as DashboardAuditEntry["outcome"],
			member: memberMap.get(String(row.actorId)) ?? fallbackMember(String(row.actorId)),
			changes: patchToChanges(
				// `changes` is a JSON column, so its type admits scalars and arrays;
				// the drain only ever writes the patch object this expects.
				typeof row.changes === "object" &&
					row.changes !== null &&
					!Array.isArray(row.changes)
					? (row.changes as Record<string, unknown>)
					: {},
			),
			reason: row.reason,
			timestamp: timestampStringToUtcIso(row.timestamp),
		}));

		return { entries, total };
	},
	{
		auth: true,
		maxAge: 30,
		swr: false,
		authorize: async (event) => {
			const guildId = getGuildParam(event);
			const guild = await getGuild(guildId);
			if (!guild) {
				throw createError({ message: "Guild not found", status: 404 });
			}
			const member = await getCurrentMember(event, guild.id);
			useLogger(event).set({ guild: { id: guildId }, member: { id: member.user.id } });
			await canManage(guild, member);
		},
		getKey: (event) => {
			const guildId = getGuildParam(event);
			const url = getRequestURL(event);
			return `guild:${guildId}:logs:activity${url.search}`;
		},
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 15, window: seconds(60) },
	},
);

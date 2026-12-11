import type { ModerationLogEntry } from "#shared/types/moderation-log";
import type {
	ModerationCaseSource,
	ModerationCaseStatus,
	ModerationTypeName,
} from "#shared/types/moderation-types";
import { db } from "#server/database/prisma";
import { resolveGuildMembers } from "#server/utils/audit/resolve-members";
import { getGuild, getCurrentMember, canManage } from "#server/utils/discord/index";
import { containsPattern } from "#server/utils/like-pattern";
import { fetchCasesData, mapModerationRow } from "#server/utils/moderation/cases";
import { getGuildParam } from "#server/utils/shared";
import { asTimestampString } from "#server/utils/timestamp-string";
import { defineWrappedCachedResponseHandler } from "#server/utils/wrappedEventHandler";
import { ModerationLogQuerySchema } from "#shared/schemas";
import {
	MODERATION_TYPE_ENCODED_MARKER,
	moderationRecordFilter,
	moderationTypeFromCode,
} from "#shared/types/moderation-types";
import { isCaseHash } from "#shared/utils/case-reference";
import { isSnowflake } from "#shared/utils/snowflake";
import { and, or } from "@prisma/orm-postgres/orm-client";
import { createError, useLogger } from "evlog";
import { defineRouteMeta } from "nitro";
import { getValidatedQuery, getRequestURL } from "nuxt/server";
import { parse } from "valibot";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildLogsModeration",
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{ name: "guild", in: "path", required: true, schema: { type: "string" } },
			{
				name: "limit",
				in: "query",
				required: false,
				schema: { default: 30, type: "integer" },
			},
			{
				name: "offset",
				in: "query",
				required: false,
				schema: { default: 0, type: "integer" },
			},
			{
				name: "userId",
				in: "query",
				required: false,
				schema: { type: "string", maxLength: 20 },
			},
			{
				name: "moderatorId",
				in: "query",
				required: false,
				schema: { type: "string", maxLength: 20 },
			},
			{ name: "typeCode", in: "query", required: false, schema: { type: "integer" } },
			{
				name: "status",
				in: "query",
				required: false,
				schema: { enum: ["open", "completed", "archived"], type: "string" },
			},
			{
				name: "source",
				in: "query",
				required: false,
				schema: { enum: ["discord", "bot"], type: "string" },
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

type ModerationCollection = ReturnType<typeof db.orm.public.ModerationAction.where>;

/**
 * Narrows the cases to one type, one state, one source, or any of them.
 * Filtering on `action` would mix the types that share one, and the state and
 * the source live in the flags, so the rows are matched on every `metadata`
 * value that encodes them, or, on a row written without the marker, on its
 * `action` and its plain flags.
 */
function whereTypeStatusAndSource(
	collection: ModerationCollection,
	type: ModerationTypeName | undefined,
	status: ModerationCaseStatus | undefined,
	source: ModerationCaseSource | undefined,
): ModerationCollection {
	if (type === undefined && status === undefined && source === undefined) return collection;

	const { encodedMetadata, legacy } = moderationRecordFilter(type, status, source);
	return collection.where((row) => {
		const encoded = row.metadata.in(encodedMetadata);
		if (legacy.length === 0) return encoded;

		return or(
			encoded,
			...legacy.map(({ action, metadata }) =>
				and(
					metadata === null
						? row.metadata.lt(MODERATION_TYPE_ENCODED_MARKER)
						: row.metadata.in(metadata),
					row.action.in([action]),
				),
			),
		);
	});
}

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

		const { limit, offset, userId, moderatorId, typeCode, status, source, from, to, q } =
			await getValidatedQuery(event, (body) => parse(ModerationLogQuerySchema, body));

		const type = typeCode === undefined ? undefined : moderationTypeFromCode(typeCode);
		if (type === null) return { entries: [], total: 0 };

		// One filtered collection, reused by the page query and the count: chaining
		// returns a new collection each time, so neither terminal disturbs the other.
		let filtered = db.orm.public.ModerationAction.where((row) =>
			row.guildId.eq(BigInt(guildId)),
		);
		if (userId) filtered = filtered.where((row) => row.targetId.eq(BigInt(userId)));
		if (moderatorId) {
			filtered = filtered.where((row) => row.moderatorId.eq(BigInt(moderatorId)));
		}
		filtered = whereTypeStatusAndSource(filtered, type, status, source);
		if (from) filtered = filtered.where((row) => row.createdAt.gte(asTimestampString(from)));
		if (to) filtered = filtered.where((row) => row.createdAt.lte(asTimestampString(to)));
		if (q) {
			// The text is part of the reason, or an ID: a Discord ID (17 to 19
			// digits) is the member's or the moderator's, a short number the case's
			// own, and eight characters that start with a letter from a to f are
			// the ID of a case.
			const text = q.trim();
			filtered = filtered.where((row) => {
				const reason = row.reason.ilike(containsPattern(q));
				if (isCaseHash(text.toLowerCase())) {
					return or(reason, row.hash.eq(text.toLowerCase()));
				}
				if (isSnowflake(text)) {
					return or(
						reason,
						row.targetId.eq(BigInt(text)),
						row.moderatorId.eq(BigInt(text)),
					);
				}
				// A case number is an `int4`: up to ten digits, and not past its maximum.
				return /^\d{1,10}$/u.test(text) && Number(text) <= 2_147_483_647
					? or(reason, row.id.eq(Number(text)))
					: reason;
			});
		}

		const [rows, { total }] = await Promise.all([
			filtered
				.orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
				.limit(limit)
				.offset(offset)
				.all(),
			filtered.aggregate((aggregate) => ({ total: aggregate.count() })),
		]);

		const idsToResolve = [
			...new Set(rows.flatMap((row) => [String(row.targetId), String(row.moderatorId)])),
		];

		const [memberMap, casesData] = await Promise.all([
			resolveGuildMembers(guildId, idsToResolve),
			fetchCasesData(
				guildId,
				rows.map((row) => row.id),
			),
		]);
		const entries: ModerationLogEntry[] = rows.map((row) =>
			mapModerationRow(row, memberMap, casesData.get(row.id)),
		);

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
			return `guild:${guildId}:logs:moderation${url.search}`;
		},
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 30, window: seconds(60) },
	},
);

import type { ReportListResponse } from "#shared/types/report";
import { db } from "#server/database/prisma";
import { resolveGuildMembers } from "#server/utils/audit/resolve-members";
import { getGuild, getCurrentMember, canManage } from "#server/utils/discord/index";
import { containsPattern } from "#server/utils/like-pattern";
import { mapReportRow, visibleReporterId } from "#server/utils/moderation/reports";
import { getGuildParam } from "#server/utils/shared";
import { defineWrappedCachedResponseHandler } from "#server/utils/wrappedEventHandler";
import { ReportQuerySchema } from "#shared/schemas";
import { or } from "@prisma/orm-postgres/orm-client";
import { createError, useLogger } from "evlog";
import { defineRouteMeta } from "nitro";
import { getValidatedQuery, getRequestURL } from "nuxt/server";
import { parse } from "valibot";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildReports",
		description:
			"List guild reports with pagination and filters for status, kind, reason, or reported member. The reporter is omitted from an anonymous report.",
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
				name: "status",
				in: "query",
				required: false,
				schema: { enum: ["Open", "Actioned", "Dismissed"], type: "string" },
			},
			{ name: "q", in: "query", required: false, schema: { type: "string", maxLength: 200 } },
			{ name: "targetId", in: "query", required: false, schema: { type: "string" } },
			{
				name: "kind",
				in: "query",
				required: false,
				schema: { enum: ["message", "member"], type: "string" },
			},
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

/** The largest value a BIGINT column holds. */
const MAX_SNOWFLAKE = 2n ** 63n - 1n;

/**
 * The member reports of a guild, newest first, for the review queue of the
 * Reports section. `q` finds a report by part of its reason or of the reported
 * tag, or by the reported member's ID. Who filed a report is sent with it,
 * unless they filed it anonymously.
 */
export default defineWrappedCachedResponseHandler(
	async (event): Promise<ReportListResponse> => {
		const log = useLogger(event);

		const guildId = getGuildParam(event);
		log.set({ guild: { id: guildId } });

		const { kind, limit, offset, q, status, targetId } = await getValidatedQuery(
			event,
			(body) => parse(ReportQuerySchema, body),
		);

		let filtered = db.orm.public.Report.where((row) => row.guildId.eq(BigInt(guildId)));
		if (status) filtered = filtered.where((row) => row.status.eq(status));
		if (targetId) filtered = filtered.where((row) => row.targetId.eq(BigInt(targetId)));
		// A report of a message keeps where the message was; a report of a member has none.
		if (kind === "message") filtered = filtered.where((row) => row.messageId.isNotNull());
		if (kind === "member") filtered = filtered.where((row) => row.messageId.isNull());
		if (q) {
			const pattern = containsPattern(q);
			// A snowflake is a whole number that fits a BIGINT: anything longer cannot be an ID.
			const targetId = /^\d{1,20}$/u.test(q) ? BigInt(q) : null;
			filtered = filtered.where((row) =>
				targetId === null || targetId > MAX_SNOWFLAKE
					? or(row.reason.ilike(pattern), row.targetTag.ilike(pattern))
					: or(
							row.reason.ilike(pattern),
							row.targetTag.ilike(pattern),
							row.targetId.eq(targetId),
						),
			);
		}

		const [rows, { total }] = await Promise.all([
			filtered
				.orderBy((row) => row.id.desc())
				.limit(limit)
				.offset(offset)
				.all(),
			filtered.aggregate((aggregate) => ({ total: aggregate.count() })),
		]);

		const reporterIds = rows.map(visibleReporterId).filter((id) => id !== null);
		const members = await resolveGuildMembers(guildId, reporterIds);

		return { entries: rows.map((row) => mapReportRow(row, members)), total };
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
			return `guild:${guildId}:reports${url.search}`;
		},
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 30, window: seconds(60) },
	},
);

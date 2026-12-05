import type { ReportEntry, ReportListResponse } from "#shared/types/report";
import type { ResultType } from "@prisma/orm-postgres/components/runtime";
import { db } from "#server/database/prisma";
import { getGuild, getCurrentMember, canManage } from "#server/utils/discord/index";
import { containsPattern } from "#server/utils/like-pattern";
import { getGuildParam } from "#server/utils/shared";
import { timestampStringToUtcIso } from "#server/utils/timestamp-string";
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
			"The largest value a BIGINT column holds. */ const MAX_SNOWFLAKE = 2n ** 63n - 1n;  type ReportRow = ResultType<typeof db.orm.public.Report>;  function mapReportRow(row: ReportRow): ReportEntry { return { id: String(row.id), targetId: String(row.targetId), targetTag: row.targetTag, reason: row.reason, content: row.content, attachments: [...row.attachments], channelId: row.channelId === null ? null : String(row.channelId), messageId: row.messageId === null ? null : String(row.messageId), status: row.status, action: row.action, caseId: row.caseId, createdAt: timestampStringToUtcIso(row.createdAt), closedAt: row.closedAt ? timestampStringToUtcIso(row.closedAt) : null, }; }  /** The member reports of a guild, newest first, for the review queue of the Moderation section. `q` finds a report by part of its reason or of the reported tag, or by the reported member's ID. Who filed a report is left out: a report can be anonymous, and the queue is about the reported member.",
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

type ReportRow = ResultType<typeof db.orm.public.Report>;

function mapReportRow(row: ReportRow): ReportEntry {
	return {
		id: String(row.id),
		targetId: String(row.targetId),
		targetTag: row.targetTag,
		reason: row.reason,
		content: row.content,
		attachments: [...row.attachments],
		channelId: row.channelId === null ? null : String(row.channelId),
		messageId: row.messageId === null ? null : String(row.messageId),
		status: row.status,
		action: row.action,
		caseId: row.caseId,
		createdAt: timestampStringToUtcIso(row.createdAt),
		closedAt: row.closedAt ? timestampStringToUtcIso(row.closedAt) : null,
	};
}

/**
 * The member reports of a guild, newest first, for the review queue of the
 * Moderation section. `q` finds a report by part of its reason or of the reported tag, or by the reported member's ID. Who filed a report is left out: a report can be
 * anonymous, and the queue is about the reported member.
 */
export default defineWrappedCachedResponseHandler(
	async (event): Promise<ReportListResponse> => {
		const log = useLogger(event);

		const guildId = getGuildParam(event);
		log.set({ guild: { id: guildId } });

		const { limit, offset, q, status } = await getValidatedQuery(event, (body) =>
			parse(ReportQuerySchema, body),
		);

		let filtered = db.orm.public.Report.where((row) => row.guildId.eq(BigInt(guildId)));
		if (status) filtered = filtered.where((row) => row.status.eq(status));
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

		return { entries: rows.map(mapReportRow), total };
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

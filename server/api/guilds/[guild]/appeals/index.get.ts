import { readAppealQueue } from "#server/utils/appeals/queue";
import { parseAppealQueueQuery } from "#server/utils/appeals/queue-route";
import { authorizeAppealFormManager } from "#server/utils/appeals/route";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";
import { getQuery } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildAppeals",
		description:
			'`GET /api/guilds/:guild/appeals?status=pending|accepted|denied|all&limit=&offset=`: the appeals of a guild, the latest first, for the review queue. Answers with `{ entries, total, counts, canReview }` (see `AppealQueueResponse`); a status or a page that is not one answers 400 `{ code: "invalid", errors }`.',
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{ name: "guild", in: "path", required: true, schema: { type: "string" } },
			{
				name: "status",
				in: "query",
				required: false,
				schema: {
					enum: ["pending", "accepted", "denied", "all"],
					type: "string",
					default: "all",
				},
			},
			{
				name: "limit",
				in: "query",
				required: false,
				schema: { default: 25, type: "integer" },
			},
			{
				name: "offset",
				in: "query",
				required: false,
				schema: { default: 0, type: "integer" },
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
								counts: { type: "object" },
								canReview: { type: "boolean" },
							},
						},
					},
				},
			},
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

/**
 * `GET /api/guilds/:guild/appeals?status=pending|accepted|denied|all&limit=&offset=`:
 * the appeals of a guild, the latest first, for the review queue. Answers with
 * `{ entries, total, counts, canReview }` (see `AppealQueueResponse`); a status
 * or a page that is not one answers 400 `{ code: "invalid", errors }`.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild, member } = useManagedGuild(event);
		const { status, limit, offset } = parseAppealQueueQuery(getQuery(event));

		return readAppealQueue({ guild, member, status, limit, offset });
	},
	{
		auth: true,
		authorize: authorizeAppealFormManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

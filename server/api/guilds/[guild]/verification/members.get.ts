import type { VerificationQueuePage } from "#shared/utils/verification";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { readVerificationQueue } from "#server/utils/verification/queue";
import {
	authorizeVerificationManager,
	parseVerificationInput,
} from "#server/utils/verification/route";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { VerificationQueueQuerySchema } from "#shared/schemas/verification";
import { defineRouteMeta } from "nitro";
import { getQuery } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildVerificationMembers",
		description:
			'`GET /api/guilds/:guild/verification/members?status=<filter>&cursor=<cursor>`: a page of the members of the last 7 days, newest first, the ones who wait with the flagged ones first, with the members resolved, the counts of the 7 days by filter and how many wait now (a `VerificationQueuePage`). `status` defaults to `all`; a status or a cursor that is not one answers 400 `{ code: "invalid", errors }`.',
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{ name: "guild", in: "path", required: true, schema: { type: "string" } },
			{
				name: "status",
				in: "query",
				required: false,
				schema: {
					enum: ["Waiting", "Verified", "Failed", "Kicked", "Banned", "all"],
					type: "string",
					default: "all",
				},
			},
			{
				name: "cursor",
				in: "query",
				required: false,
				schema: { type: "string", pattern: "^(?:[01]-)?\\d{1,18}$" },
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
								nextCursor: { anyOf: [{ type: "null" }, { type: "string" }] },
								counts: { type: "object" },
								waiting: { type: "number" },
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
 * `GET /api/guilds/:guild/verification/members?status=<filter>&cursor=<cursor>`:
 * a page of the members of the last 7 days, newest first, the ones who wait
 * with the flagged ones first. It has the members resolved, the counts of the 7 days by filter and how many wait now
 * (a `VerificationQueuePage`). `status` defaults to `all`; a status or a cursor
 * that is not one answers 400 `{ code: "invalid", errors }`.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<VerificationQueuePage> => {
		const { guild } = useManagedGuild(event);
		const { status, cursor } = parseVerificationInput(
			VerificationQueueQuerySchema,
			getQuery(event),
			"query",
		);

		event.res.headers.set("Cache-Control", "private, no-store");
		return readVerificationQueue({ guildId: guild.id, status, cursor });
	},
	{
		auth: true,
		authorize: authorizeVerificationManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

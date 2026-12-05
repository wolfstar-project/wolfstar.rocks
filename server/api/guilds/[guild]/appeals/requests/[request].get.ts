import { readAppealRequestOutcome } from "#server/utils/appeals/queue";
import { AppealQueueError } from "#server/utils/appeals/queue-error";
import { throwAppealQueueError } from "#server/utils/appeals/queue-route";
import { authorizeAppealFormManager } from "#server/utils/appeals/route";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";
import { getRouterParam } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildAppealsRequestsRequest",
		description:
			'`GET /api/guilds/:guild/appeals/requests/:request`: where a request to decide an appeal is, which the page polls until the bot has done it. Answers with `{ id, state: "pending" | "done" | "failed", code, detail }` (see `AppealRequestOutcome`); 404 `{ code: "unknown" }` for a request that is not one of the guild.',
		security: [{ secureSession: [] }, { localSession: [] }],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								id: { type: "string" },
								state: { type: "string" },
								code: { anyOf: [{ type: "null" }, { type: "string" }] },
								detail: { anyOf: [{ type: "null" }, { type: "string" }] },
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
 * `GET /api/guilds/:guild/appeals/requests/:request`: where a request to decide
 * an appeal is, which the page polls until the bot has done it. Answers with
 * `{ id, state: "pending" | "done" | "failed", code, detail }` (see
 * `AppealRequestOutcome`); 404 `{ code: "unknown" }` for a request that is not
 * one of the guild.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const requestId = getRouterParam(event, "request") ?? "";

		const outcome = await readAppealRequestOutcome(guild.id, requestId);
		if (outcome === null) throwAppealQueueError(new AppealQueueError("unknown"));
		return outcome;
	},
	{
		auth: true,
		authorize: authorizeAppealFormManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 5, window: seconds(1) },
	},
);

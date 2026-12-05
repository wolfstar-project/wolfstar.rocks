import type { JoinGuardRequestState } from "#shared/utils/join-guard";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { JoinGuardQueueError, readJoinGuardRequestState } from "#server/utils/join-guard/queue";
import {
	authorizeJoinGuardManager,
	readJoinGuardRowParam,
	throwJoinGuardQueueError,
} from "#server/utils/join-guard/route";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";
import { setResponseHeader } from "nitro/h3";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildJoinguardRequestsRequest",
		description:
			'`GET /api/guilds/:guild/joinguard/requests/:request`: whether the bot has done a request yet, and why it could not (a `JoinGuardRequestState`), which the dashboard polls. 404 `{ code: "unknown" }` for a request of another guild.',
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
								kind: { type: "string" },
								processed: { type: "boolean" },
								error: { anyOf: [{ type: "null" }, { type: "object" }] },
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
 * `GET /api/guilds/:guild/joinguard/requests/:request`: whether the bot has
 * done a request yet, and why it could not (a `JoinGuardRequestState`), which
 * the dashboard polls. 404 `{ code: "unknown" }` for a request of another guild.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<JoinGuardRequestState> => {
		const { guild } = useManagedGuild(event);
		const requestId = readJoinGuardRowParam(event, "request");

		const state = await readJoinGuardRequestState(guild.id, requestId);
		if (state === null) throwJoinGuardQueueError(new JoinGuardQueueError("unknown"));

		setResponseHeader(event, "Cache-Control", "private, no-store");
		return state;
	},
	{
		auth: true,
		authorize: authorizeJoinGuardManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 5, window: seconds(1) },
	},
);

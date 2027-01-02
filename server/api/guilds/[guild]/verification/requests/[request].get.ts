import type { VerificationRequestState } from "#shared/utils/verification";
import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	VerificationQueueError,
	readVerificationRequestState,
} from "#server/utils/verification/queue";
import {
	authorizeVerificationManager,
	readVerificationRowParam,
	throwVerificationQueueError,
} from "#server/utils/verification/route";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildVerificationRequestsRequest",
		description:
			'`GET /api/guilds/:guild/verification/requests/:request`: whether the bot has done a request yet, and why it could not (a `VerificationRequestState`), which the dashboard polls. 404 `{ code: "unknown" }` for a request of another guild.',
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
 * `GET /api/guilds/:guild/verification/requests/:request`: whether the bot has
 * done a request yet, and why it could not (a `VerificationRequestState`), which
 * the dashboard polls. 404 `{ code: "unknown" }` for a request of another guild.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<VerificationRequestState> => {
		const { guild } = useManagedGuild(event);
		const requestId = readVerificationRowParam(event, "request");

		const state = await readVerificationRequestState(guild.id, requestId);
		if (state === null) throwVerificationQueueError(new VerificationQueueError("unknown"));

		event.res.headers.set("Cache-Control", "private, no-store");
		return state;
	},
	{
		auth: true,
		authorize: authorizeVerificationManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 5, window: seconds(1) },
	},
);

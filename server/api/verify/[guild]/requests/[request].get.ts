import type { VerificationRequestState } from "#shared/utils/verification";
import {
	VerificationQueueError,
	readVerificationRequestState,
} from "#server/utils/verification/queue";
import {
	readVerificationRowParam,
	readVerificationVerifyGuildParam,
	throwVerificationQueueError,
} from "#server/utils/verification/route";
import { readVerifyMemberId } from "#server/utils/verification/verify";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getVerifyGuildRequestsRequest",
		description:
			'`GET /api/verify/:guild/requests/:request` (signed in): whether the bot has passed the member yet, and why it could not (a `VerificationRequestState`), which the page polls. Only the member\'s own `Trust` and `Captcha` requests are read: 404 `{ code: "unknown" }` for any other.',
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
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

/**
 * `GET /api/verify/:guild/requests/:request` (signed in): whether the bot has
 * passed the member yet, and why it could not (a `VerificationRequestState`),
 * which the page polls. Only the member's own `Trust` and `Captcha` requests are read: 404
 * `{ code: "unknown" }` for any other.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<VerificationRequestState> => {
		const guildId = readVerificationVerifyGuildParam(event);
		const requestId = readVerificationRowParam(event, "request");
		const userId = await readVerifyMemberId(event);

		const state = await readVerificationRequestState(guildId, requestId, { userId });
		if (state === null) throwVerificationQueueError(new VerificationQueueError("unknown"));

		event.res.headers.set("Cache-Control", "private, no-store");
		return state;
	},
	{
		auth: true,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 5, window: seconds(1) },
	},
);

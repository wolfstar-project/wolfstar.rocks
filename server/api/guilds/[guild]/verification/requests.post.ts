import { useManagedGuild } from "#server/utils/guilds/manager";
import { requestVerificationModeratorAction } from "#server/utils/verification/queue";
import {
	auditVerificationRequest,
	authorizeVerificationManager,
	parseVerificationInput,
	throwVerificationQueueError,
} from "#server/utils/verification/route";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { VerificationModeratorRequestBodySchema } from "#shared/schemas/verification";
import { defineRouteMeta } from "nitro";
import { readBody } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "postGuildsGuildVerificationRequests",
		description:
			'`POST /api/guilds/:guild/verification/requests`: asks the bot to let in or to kick a member who waits. The body is a `VerificationModeratorRequestBody`. Answers 202 `{ id }`: the bot acts, see `GET …/requests/:request` for how it went. 404 `{ code: "unknown" }` for a row of the queue that is not the guild\'s, 409 `{ code: "notWaiting" }` for a member who does not wait anymore.',
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						oneOf: [
							{
								type: "object",
								properties: {
									kind: { const: "Verify" },
									memberRowId: { type: "string", pattern: "^\\d{1,18}$" },
								},
								required: ["kind", "memberRowId"],
							},
							{
								type: "object",
								properties: {
									kind: { const: "Kick" },
									memberRowId: { type: "string", pattern: "^\\d{1,18}$" },
									reason: { type: "string", maxLength: 500 },
								},
								required: ["kind", "memberRowId"],
							},
						],
					},
				},
			},
			description: "Validated by VerificationModeratorRequestBodySchema.",
		},
		responses: {
			"202": {
				description: "Accepted",
				content: {
					"application/json": {
						schema: { type: "object", properties: { id: { type: "string" } } },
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
 * `POST /api/guilds/:guild/verification/requests`: asks the bot to let in or to
 * kick a member who waits. The body is a `VerificationModeratorRequestBody`. Answers 202
 * `{ id }`: the bot acts, see `GET …/requests/:request` for how it went. 404
 * `{ code: "unknown" }` for a row of the queue that is not the guild's, 409
 * `{ code: "notWaiting" }` for a member who does not wait anymore.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild, member } = useManagedGuild(event);
		const body = parseVerificationInput(
			VerificationModeratorRequestBodySchema,
			await readBody(event),
		);

		// The moderator is named by their Discord ID, which the bot checks and
		// logs: `member` is Discord's, the session's user ID is not one.
		const { requestId, userId } = await requestVerificationModeratorAction({
			guildId: guild.id,
			moderatorId: member.user.id,
			body,
		}).catch(throwVerificationQueueError);

		auditVerificationRequest(event, { body, userId, requestId });
		event.res.status = 202;
		return { id: requestId };
	},
	{
		auth: true,
		authorize: authorizeVerificationManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(1) },
	},
);

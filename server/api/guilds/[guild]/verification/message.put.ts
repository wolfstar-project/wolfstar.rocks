import type { VerificationStagesState } from "#shared/utils/verification-stages";
import { verificationStageStore } from "#server/database/settings/verification/store";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { useApi } from "#server/utils/shared";
import {
	checkVerificationChannel,
	fetchVerificationDiscordFacts,
} from "#server/utils/verification/discord";
import { postVerificationMessage } from "#server/utils/verification/message";
import {
	authorizeVerificationManager,
	parseVerificationInput,
} from "#server/utils/verification/route";
import {
	auditVerificationMessageChange,
	readVerificationStagesState,
	throwVerificationMessageChannelFailure,
	unwrapVerificationChange,
} from "#server/utils/verification/stages-route";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { VerificationMessageBodySchema } from "#shared/schemas/verification-stages";
import { defineRouteMeta } from "nitro";
import { readBody } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "putGuildsGuildVerificationMessage",
		description:
			'`PUT /api/guilds/:guild/verification/message`: posts the verification message in a channel, or moves it there, and answers the stages. A message that stands in that channel already is updated in place. The body carries the revision the page read.  422 `{ code: "messageChannel" }` for a channel that is no text channel of the server and `{ code: "messagePermissions", missing }` for one WolfStar cannot post in, nothing posted either way; 409 `{ code: "conflict" }` when the verification changed since that revision, in which case the message that was posted is deleted again.',
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							revision: { type: "integer", minimum: 0 },
							channelId: { type: "string" },
						},
						required: ["revision", "channelId"],
					},
				},
			},
			description: "Validated by VerificationMessageBodySchema.",
		},
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								revision: { type: "number" },
								messageChannelId: { anyOf: [{ type: "null" }, { type: "string" }] },
								stages: { type: "array", items: { type: "object" } },
								week: {
									type: "object",
									properties: {
										passed: { type: "number" },
										failed: { type: "number" },
										waiting: { type: "number" },
									},
								},
								weekByStage: { type: "object" },
								blockers: { type: "array", items: { type: "object" } },
								captchaAvailable: { type: "boolean" },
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
 * `PUT /api/guilds/:guild/verification/message`: posts the verification message
 * in a channel, or moves it there, and answers the stages. A message
 * that stands in that channel already is updated in place. The body carries
 * the revision the page read.
 *
 * 422 `{ code: "messageChannel" }` for a channel that is no text channel of the
 * server and `{ code: "messagePermissions", missing }` for one WolfStar cannot
 * post in, nothing posted either way; 409 `{ code: "conflict" }` when the
 * verification changed since that revision, in which case the message that was
 * posted is deleted again.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<VerificationStagesState> => {
		const { guild } = useManagedGuild(event);
		const body = parseVerificationInput(VerificationMessageBodySchema, await readBody(event));

		const facts = await fetchVerificationDiscordFacts(guild);
		const failure = checkVerificationChannel(facts, body.channelId);
		if (failure !== null) throwVerificationMessageChannelFailure(failure);

		const posted = unwrapVerificationChange(
			await postVerificationMessage({
				api: useApi(),
				channelId: body.channelId,
				guildId: guild.id,
				revision: body.revision,
				store: verificationStageStore,
			}),
		);

		// An update in place writes nothing, so there is no change to record. A message
		// posted again in the same channel is one: it is a new message.
		if (!posted.edited) {
			auditVerificationMessageChange(
				event,
				posted.previousChannelId === null || posted.previousMessageId === null
					? null
					: { channelId: posted.previousChannelId, messageId: posted.previousMessageId },
				{ channelId: body.channelId, messageId: posted.messageId },
			);
		}
		return readVerificationStagesState(verificationStageStore, guild, { facts });
	},
	{
		auth: true,
		authorize: authorizeVerificationManager,
		onError(log, error) {
			log.error(error);
		},
		// A post is a message in somebody's channel: one every few seconds is plenty.
		rateLimit: { enabled: true, limit: 3, window: seconds(10) },
	},
);

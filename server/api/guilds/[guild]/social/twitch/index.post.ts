import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	auditSocialTwitch,
	authorizeSocialManager,
	socialActorId,
	throwInvalidSocialRequest,
	unwrapSocialResult,
} from "#server/utils/social/route";
import { addSocialTwitch } from "#server/utils/social/staryl";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { SocialTwitchBodySchema } from "#shared/utils/social";
import { defineRouteMeta } from "nitro";
import { readBody, setResponseStatus } from "nuxt/server";
import { safeParse } from "valibot";

defineRouteMeta({
	openAPI: {
		operationId: "postGuildsGuildSocialTwitch",
		description:
			"`POST /api/guilds/:guild/social/twitch`: notifies a channel when a streamer goes live (`StreamOnline`) or offline (`StreamOffline`, which needs a message). Staryl checks the streamer and the channel, and answers with the server's Twitch live subscriptions, which this passes on with 201.",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							streamer: { type: "string" },
							channelId: { type: "string" },
							type: {
								enum: [
									"Attachments",
									"Capitals",
									"Characters",
									"Duplicates",
									"Emojis",
									"ImageSpam",
									"Invites",
									"Links",
									"LinksCooldown",
									"MaskedLinks",
									"MassMentions",
									"MentionsCooldown",
									"MessageDuplicates",
									"MessageSpam",
									"Newlines",
									"Phishing",
									"Polls",
									"Spoilers",
									"Stickers",
									"StickersCooldown",
									"Words",
									"Zalgo",
								],
							},
							message: {
								anyOf: [{ type: "string", maxLength: 200 }, { type: "null" }],
								default: null,
							},
						},
						required: ["streamer", "channelId", "type"],
					},
				},
			},
			description: "Validated by SocialTwitchBodySchema.",
		},
		responses: {
			"201": {
				description: "Created",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								twitch: {
									anyOf: [
										{ type: "null" },
										{ type: "array", items: { type: "object" } },
									],
								},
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
 * `POST /api/guilds/:guild/social/twitch`: notifies a channel when a streamer
 * goes live (`StreamOnline`) or offline (`StreamOffline`, which needs a
 * message). Staryl checks the streamer and the channel, and answers with the
 * server's Twitch live subscriptions, which this passes on with 201.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);

		const body = safeParse(SocialTwitchBodySchema, await readBody(event));
		if (!body.success) throwInvalidSocialRequest();

		const { subscription, twitch } = unwrapSocialResult(
			event,
			await addSocialTwitch(guild.id, socialActorId(event), body.output),
		);

		// Staryl answers no subscription when it saved one and could not read it back. The add is
		// recorded all the same, from what was asked for.
		auditSocialTwitch(
			event,
			null,
			subscription ?? {
				channelId: body.output.channelId,
				message: body.output.message,
				streamerId: body.output.streamer,
				streamerName: null,
				type: body.output.type,
			},
		);
		setResponseStatus(event, 201);
		return { twitch };
	},
	{
		auth: true,
		authorize: authorizeSocialManager,
		onError(log, error) {
			log.error(error);
		},
		// An add makes Staryl ask Twitch twice, so it is as dear as a social add.
		rateLimit: { enabled: true, limit: 5, window: seconds(10) },
	},
);

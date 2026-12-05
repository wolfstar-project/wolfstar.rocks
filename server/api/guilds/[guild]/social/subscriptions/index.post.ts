import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	auditSocialSubscription,
	authorizeSocialManager,
	socialActorId,
	throwInvalidSocialRequest,
	throwSocialProviderTurnedOff,
	unwrapSocialResult,
} from "#server/utils/social/route";
import { addSocialSubscription } from "#server/utils/social/staryl";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { isSocialProviderTurnedOff, SocialSubscriptionBodySchema } from "#shared/utils/social";
import { defineRouteMeta } from "nitro";
import { readBody, setResponseStatus } from "nuxt/server";
import { safeParse } from "valibot";

defineRouteMeta({
	openAPI: {
		operationId: "postGuildsGuildSocialSubscriptions",
		description:
			"`POST /api/guilds/:guild/social/subscriptions`: follows an account or a feed in a channel: `provider`, `target`, `channelId` and an optional `message`. Staryl checks the target and the channel, and answers with the server's subscriptions, which this passes on with 201.",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							provider: {
								enum: [
									"Rss",
									"Reddit",
									"Bluesky",
									"Mastodon",
									"YouTube",
									"TwitchVideos",
									"TwitchClips",
									"X",
									"Instagram",
									"TikTok",
								],
								type: "string",
							},
							target: { type: "string", minLength: 1, maxLength: 500 },
							channelId: { type: "string" },
							message: {
								anyOf: [{ type: "string", maxLength: 200 }, { type: "null" }],
								default: null,
							},
						},
						required: ["provider", "target", "channelId"],
					},
				},
			},
			description: "Validated by SocialSubscriptionBodySchema.",
		},
		responses: {
			"201": {
				description: "Created",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								subscriptions: {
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
 * `POST /api/guilds/:guild/social/subscriptions`: follows an account or a feed
 * in a channel: `provider`, `target`, `channelId` and an optional `message`.
 * Staryl checks the target and the channel, and answers with the server's
 * subscriptions, which this passes on with 201.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);

		const body = safeParse(SocialSubscriptionBodySchema, await readBody(event));
		if (!body.success) throwInvalidSocialRequest();
		if (isSocialProviderTurnedOff(body.output.provider)) throwSocialProviderTurnedOff();

		const { subscription, subscriptions } = unwrapSocialResult(
			event,
			await addSocialSubscription(guild.id, socialActorId(event), body.output),
		);

		// Staryl answers no subscription when it saved one and could not read it back. The add is
		// recorded all the same, from what was asked for, under a source that is not known yet.
		auditSocialSubscription(
			event,
			null,
			subscription ?? {
				channelId: body.output.channelId,
				displayName: body.output.target,
				message: body.output.message ?? null,
				provider: body.output.provider,
				sourceId: "unknown",
				target: body.output.target,
			},
		);
		setResponseStatus(event, 201);
		return { subscriptions };
	},
	{
		auth: true,
		authorize: authorizeSocialManager,
		onError(log, error) {
			log.error(error);
		},
		// An add makes Staryl read a third party, so it is the dearest call here.
		rateLimit: { enabled: true, limit: 5, window: seconds(10) },
	},
);

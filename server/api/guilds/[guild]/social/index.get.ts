import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	authorizeSocialManager,
	socialActorId,
	unwrapSocialResult,
} from "#server/utils/social/route";
import { readSocialState } from "#server/utils/social/staryl";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildSocial",
		description:
			"`GET /api/guilds/:guild/social`: the Social module of a server, as Staryl holds it: whether Staryl is in the server, the module's switch, the platforms and every subscription. Not cached: Staryl changes a subscription's health on its own, and `/subscriptions` changes the list.",
		security: [{ secureSession: [] }, { localSession: [] }],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								installed: { type: "boolean" },
								enabled: { type: "boolean" },
								limits: {
									type: "object",
									properties: {
										subscriptions: { type: "number" },
										twitchLive: { type: "number" },
										xAccounts: { type: "number" },
										messageLength: { type: "number" },
										targetLength: { type: "number" },
									},
								},
								providers: { type: "array", items: { type: "object" } },
								twitchLiveConfigured: { type: "boolean" },
								subscriptions: { type: "array", items: { type: "object" } },
								twitch: { type: "array", items: { type: "object" } },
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
 * `GET /api/guilds/:guild/social`: the Social module of a server, as Staryl
 * holds it: whether Staryl is in the server, the module's switch, the
 * platforms and every subscription. Not cached: Staryl changes a
 * subscription's health on its own, and `/subscriptions` changes the list.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		return unwrapSocialResult(event, await readSocialState(guild.id, socialActorId(event)));
	},
	{
		auth: true,
		authorize: authorizeSocialManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

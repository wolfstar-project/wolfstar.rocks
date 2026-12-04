import { invalidateGuildCache, shouldRefreshCurrentUserCache } from "#server/utils/discord/cache";
import { getCurrentUser, transformOauthGuildsAndUser } from "#server/utils/discord/index";
import { defineWrappedCachedResponseHandler } from "#server/utils/wrappedEventHandler";
import { createError, useLogger } from "evlog";
import { getQuery } from "nuxt/server";

export default defineWrappedCachedResponseHandler(
	async (event) => {
		const log = useLogger(event);

		const { user, guilds } = await getCurrentUser(event);
		const fresh = shouldRefreshCurrentUserCache(event);

		if (fresh) {
			await Promise.all(guilds.map((guild) => invalidateGuildCache(guild.id)));
		}

		log.set({ user: { id: user.id } });
		log.set({ result: { guildCount: guilds.length } });

		const transformedData = await transformOauthGuildsAndUser(
			{ guilds, user },
			{ fresh },
		).catch((error) => {
			throw createError({
				why: "Failed to transform guilds and user data",
				message: "An error occurred while processing your data",
				status: 500,
				cause: error,
			});
		});

		return { ...transformedData, guilds };
	},
	{
		auth: true,
		// Guild routes authorize every read and write independently of this list.
		name: "userServerList",
		getKey: async (event) => (await requireUserSession(event)).user.id,
		// A miss still needs the signed Discord account cookie to resolve its token.
		varies: ["cookie"],
		maxAge: 15,
		swr: true,
		staleMaxAge: 45,
		shouldBypassCache: (event) => getQuery(event).refresh === "true",
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(5) },
	},
);

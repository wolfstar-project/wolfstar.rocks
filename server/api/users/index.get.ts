import type { H3Event } from "nitro/h3";
import { readBotGuildIds } from "#server/utils/discord/bot-guilds";
import { invalidateGuildCache, shouldRefreshCurrentUserCache } from "#server/utils/discord/cache";
import { getCurrentUser, transformOauthGuildsAndUser } from "#server/utils/discord/index";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { UserServerListQuerySchema } from "#shared/schemas/user-server-list";
import { createError, useLogger } from "evlog";
import { defineCachedFunction } from "nitro/cache";
import { setResponseHeader } from "nitro/h3";
import { getValidatedQuery } from "nuxt/server";
import { parse } from "valibot";

const readServerList = defineCachedFunction(
	async (event: H3Event) => {
		const log = useLogger(event);
		const fresh = shouldRefreshCurrentUserCache(event);
		const prefetchedBotGuildIds = readBotGuildIds(fresh);
		// The list's length is unknown until the OAuth read answers, so the bot's list
		// starts for every miss. Small lists do not await it; it is shared for a minute,
		// so only a refresh pays a Discord read. Its work still belongs to this request.
		event.waitUntil(prefetchedBotGuildIds);
		const { user, guilds } = await getCurrentUser(event);

		if (fresh) {
			await Promise.all(guilds.map((guild) => invalidateGuildCache(guild.id)));
		}

		log.set({ user: { id: user.id } });
		log.set({ result: { guildCount: guilds.length } });

		const transformedData = await transformOauthGuildsAndUser(
			{ guilds, user },
			{ fresh, prefetchedBotGuildIds, waitUntil: (promise) => event.waitUntil(promise) },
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
		name: "userServerList",
		getKey: async (event) => (await requireUserSession(event)).user.id,
		maxAge: 15,
		swr: true,
		staleMaxAge: 45,
	},
);

export default defineWrappedResponseHandler(
	async (event) => {
		const { refresh } = await getValidatedQuery(event, (query) =>
			parse(UserServerListQuerySchema, query),
		);
		if (refresh) {
			await Promise.all([readServerList.invalidate(event), getCurrentUser.invalidate(event)]);
		}
		setResponseHeader(event, "Cache-Control", "private, no-store");
		return readServerList(event);
	},
	{
		auth: true,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(5) },
	},
);

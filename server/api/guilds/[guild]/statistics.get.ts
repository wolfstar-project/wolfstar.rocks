import type { GuildStatistics } from "#shared/utils/statistics";
import { db } from "#server/database/prisma";
import { authorizeGuildManager } from "#server/utils/guilds/manager";
import { getGuildParam } from "#server/utils/shared";
import { readGuildStatistics } from "#server/utils/statistics";
import { defineWrappedCachedResponseHandler } from "#server/utils/wrappedEventHandler";
import { GuildStatisticsQuerySchema } from "#shared/schemas";
import { useLogger } from "evlog";
import { defineRouteMeta } from "nitro";
import { getRequestURL, getValidatedQuery } from "nuxt/server";
import { parse } from "valibot";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildStatistics",
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{ name: "guild", in: "path", required: true, schema: { type: "string" } },
			{
				name: "days",
				in: "query",
				required: true,
				schema: { type: "integer", enum: [7, 30, 90] },
			},
			{
				name: "timeZone",
				in: "query",
				required: true,
				schema: { type: "string", maxLength: 64 },
			},
		],
		responses: {
			"200": {
				description: "OK",
				content: { "application/json": { schema: { type: "object" } } },
			},
			"400": { description: "Bad Request" },
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"404": { description: "Not Found" },
			"429": { description: "Too Many Requests" },
		},
	},
});

/**
 * `GET /api/guilds/:guild/statistics`: what the bot did in a server and how
 * its commands were used, over the last 7, 30 or 90 days. Every number is a
 * count of rows the bot wrote; nothing is estimated.
 */
export default defineWrappedCachedResponseHandler(
	async (event): Promise<GuildStatistics> => {
		const guildId = getGuildParam(event);
		useLogger(event).set({ guild: { id: guildId } });

		const { days, timeZone } = await getValidatedQuery(event, (query) =>
			parse(GuildStatisticsQuerySchema, query),
		);

		return readGuildStatistics(db, { days, guildId, now: new Date(), timeZone });
	},
	{
		auth: true,
		maxAge: 60,
		swr: false,
		// Runs on a cache hit too, so a cached answer never reaches a member who cannot manage the server.
		authorize: authorizeGuildManager("Insufficient permissions to read the statistics"),
		getKey: (event) => {
			const guildId = getGuildParam(event);
			return `guild:${guildId}:statistics${getRequestURL(event).search}`;
		},
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 20, window: seconds(60) },
	},
);

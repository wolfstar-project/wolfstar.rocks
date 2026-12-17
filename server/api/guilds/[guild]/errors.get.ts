import type { GuildErrorLog } from "#shared/utils/guild-errors";
import { botApiFetch } from "#server/utils/bot-api/session";
import { authorizeGuildErrorManager, throwGuildErrorBotRefusal } from "#server/utils/guild-errors";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { parseGuildErrorLog } from "#shared/utils/guild-errors";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildErrors",
		description:
			"`GET /api/guilds/:guild/errors`: the error log of a server, what the bot failed to do there in the last 7 days, the latest first, read from the bot's `GET /guilds/:guild/errors`. Each entry says what failed (`source`), why (`cause`), in which channel, how many times and when. A bot that cannot be reached answers 502.",
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [{ name: "guild", in: "path", required: true, schema: { type: "string" } }],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: { entries: { type: "array", items: { type: "object" } } },
						},
					},
				},
			},
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"429": { description: "Too Many Requests" },
			"502": { description: "Bad Gateway" },
		},
	},
});

/**
 * `GET /api/guilds/:guild/errors`: the error log of a server. The bot keeps it
 * in Redis, so it is read through the bot's API, as who asks.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<GuildErrorLog> => {
		const { guild, member } = useManagedGuild(event);
		const answer = await botApiFetch<unknown>(
			member.user.id,
			`/guilds/${guild.id}/errors`,
		).catch(throwGuildErrorBotRefusal);

		event.res.headers.set("Cache-Control", "private, no-store");
		return parseGuildErrorLog(answer);
	},
	{
		auth: true,
		authorize: authorizeGuildErrorManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

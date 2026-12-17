import { botApiFetch } from "#server/utils/bot-api/session";
import {
	auditGuildErrorsRemoved,
	authorizeGuildErrorManager,
	throwGuildErrorBotRefusal,
} from "#server/utils/guild-errors";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "deleteGuildsGuildErrors",
		description:
			"`DELETE /api/guilds/:guild/errors`: empties the error log of a server, through the bot's `DELETE /guilds/:guild/errors`. Answers 204; a bot that cannot be reached answers 502.",
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [{ name: "guild", in: "path", required: true, schema: { type: "string" } }],
		responses: {
			"204": { description: "Emptied" },
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"429": { description: "Too Many Requests" },
			"502": { description: "Bad Gateway" },
		},
	},
});

export default defineWrappedResponseHandler(
	async (event) => {
		const { guild, member } = useManagedGuild(event);
		await botApiFetch<unknown>(member.user.id, `/guilds/${guild.id}/errors`, {
			method: "DELETE",
		}).catch(throwGuildErrorBotRefusal);

		auditGuildErrorsRemoved(event, null);
		event.res.status = 204;
		return null;
	},
	{
		auth: true,
		authorize: authorizeGuildErrorManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 5, window: seconds(60) },
	},
);

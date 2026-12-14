import { botApiFetch } from "#server/utils/bot-api/session";
import {
	auditGuildErrorsRemoved,
	authorizeGuildErrorManager,
	readGuildErrorParam,
	throwGuildErrorBotRefusal,
} from "#server/utils/guild-errors";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "deleteGuildsGuildErrorsError",
		description:
			"`DELETE /api/guilds/:guild/errors/:error`: removes one failure from the error log of a server once it is fixed, through the bot's `DELETE /guilds/:guild/errors/:error`. Answers 204, also for a failure that is no longer there; an ID that is not one answers 400, a bot that cannot be reached 502.",
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{ name: "guild", in: "path", required: true, schema: { type: "string" } },
			{
				name: "error",
				in: "path",
				required: true,
				schema: { type: "string", pattern: String.raw`^[\da-f]{16}$` },
			},
		],
		responses: {
			"204": { description: "Removed" },
			"400": { description: "Bad Request" },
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
		const id = readGuildErrorParam(event);
		await botApiFetch<unknown>(member.user.id, `/guilds/${guild.id}/errors/${id}`, {
			method: "DELETE",
		}).catch(throwGuildErrorBotRefusal);

		auditGuildErrorsRemoved(event, id);
		event.res.status = 204;
		return null;
	},
	{
		auth: true,
		authorize: authorizeGuildErrorManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 20, window: seconds(60) },
	},
);

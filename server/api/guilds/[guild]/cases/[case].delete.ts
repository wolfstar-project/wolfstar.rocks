import { botApiFetch } from "#server/utils/bot-api/session";
import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	auditCaseDeleted,
	authorizeCaseModerator,
	readCaseParam,
	throwCaseBotRefusal,
} from "#server/utils/moderation/case-write";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";
import { setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "deleteGuildsGuildCasesCase",
		description:
			"`DELETE /api/guilds/:guild/cases/:case`: deletes a case, through the bot's `DELETE /guilds/:guild/cases/:case`. Only the moderator level. Answers 204; a refusal is `{ code }`: 403 `forbidden`, 404 `notFound`, 502 `unavailable`.",
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{ name: "guild", in: "path", required: true, schema: { type: "string" } },
			{
				name: "case",
				in: "path",
				required: true,
				schema: { type: "string" },
				description: "The ID of the case, or its number.",
			},
		],
		responses: {
			"204": { description: "Deleted" },
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"404": { description: "Not Found" },
			"429": { description: "Too Many Requests" },
			"502": { description: "Bad Gateway" },
		},
	},
});

export default defineWrappedResponseHandler(
	async (event) => {
		const { guild, member } = useManagedGuild(event);
		const target = await readCaseParam(event, guild.id);

		await botApiFetch<unknown>(member.user.id, `/guilds/${guild.id}/cases/${target.id}`, {
			method: "DELETE",
		}).catch(throwCaseBotRefusal);

		auditCaseDeleted(event, target.number);
		setResponseStatus(event, 204);
		return null;
	},
	{
		auth: true,
		authorize: authorizeCaseModerator,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(60) },
	},
);

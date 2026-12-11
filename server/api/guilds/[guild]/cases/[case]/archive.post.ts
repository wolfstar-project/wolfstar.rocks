import type { ModerationCaseWriteOutcome } from "#shared/types/moderation-log";
import { botApiFetch } from "#server/utils/bot-api/session";
import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	auditCaseChange,
	authorizeCaseModerator,
	readCaseParam,
	throwCaseBotRefusal,
	throwInvalidCaseBody,
} from "#server/utils/moderation/case-write";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { parseCaseCloseData } from "#shared/utils/case-edit";
import { defineRouteMeta } from "nitro";
import { readBody } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "postGuildsGuildCasesCaseArchive",
		description:
			"`POST /api/guilds/:guild/cases/:case/archive`: archives a case with an optional `reason`, through the bot's `POST /guilds/:guild/cases/:case/archive`, as `/archive` and the `Archive` button of the case menu do. The body may be empty; `notify` tells the member in a direct message. Only the moderator level. Answers the bot's `{ changes, warnings }`; a refusal is `{ code }`: 400 `invalid`, 403 `forbidden`, 404 `notFound`, 502 `unavailable`.",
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
		requestBody: {
			required: false,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							reason: { type: ["string", "null"], maxLength: 500 },
							notify: { type: "boolean" },
						},
					},
				},
			},
			description: "Validated by parseCaseCloseData.",
		},
		responses: {
			"200": { description: "What changed and what the bot could not carry out" },
			"400": { description: "Bad Request" },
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

		// Closing without a body is fine, but a body that is not JSON is refused, not read as empty.
		const hasBody =
			Number(event.req.headers.get("content-length") ?? 0) > 0 ||
			event.req.headers.has("transfer-encoding");
		const parsed = parseCaseCloseData(hasBody ? await readBody(event) : null);
		if (parsed.errors) throwInvalidCaseBody(parsed.errors);

		const outcome = await botApiFetch<ModerationCaseWriteOutcome>(
			member.user.id,
			`/guilds/${guild.id}/cases/${target.id}/archive`,
			{ body: { ...parsed.data }, method: "POST" },
		).catch(throwCaseBotRefusal);

		auditCaseChange(event, target.number, outcome.changes);
		return outcome;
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

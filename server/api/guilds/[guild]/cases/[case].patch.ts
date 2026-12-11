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
import { parseCaseEditData } from "#shared/utils/case-edit";
import { defineRouteMeta } from "nitro";
import { readBody } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "patchGuildsGuildCasesCase",
		description:
			"`PATCH /api/guilds/:guild/cases/:case`: edits the reason, the duration (as `/case edit` reads it, `0` removes it) and the note of the moderators of a case, through the bot's `PATCH /guilds/:guild/cases/:case`, so the moderation log and the task of the case follow and the edit is in its history. A key left out stays, `null` removes the reason or the note. Only the moderator level. Answers the bot's `{ changes, warnings }`; a refusal is `{ code }`: 400 `invalid` with its `errors`, 403 `forbidden`, 404 `notFound`, 502 `unavailable`.",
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
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							reason: { type: ["string", "null"], maxLength: 500 },
							duration: { type: "string", maxLength: 50 },
							staffNote: { type: ["string", "null"], maxLength: 1000 },
							notify: { type: "boolean" },
						},
					},
				},
			},
			description: "Validated by parseCaseEditData.",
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

		const parsed = parseCaseEditData(await readBody(event));
		if (parsed.errors) throwInvalidCaseBody(parsed.errors);

		const outcome = await botApiFetch<ModerationCaseWriteOutcome>(
			member.user.id,
			`/guilds/${guild.id}/cases/${target.id}`,
			{ body: { ...parsed.data }, method: "PATCH" },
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

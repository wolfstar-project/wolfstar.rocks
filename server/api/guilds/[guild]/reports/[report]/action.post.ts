import type { ReportReviewOutcome } from "#shared/types/report";
import { botApiFetch } from "#server/utils/bot-api/session";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { authorizeCaseModerator } from "#server/utils/moderation/case-write";
import {
	auditReportClosed,
	readReportParam,
	throwInvalidReportBody,
	throwReportBotRefusal,
} from "#server/utils/moderation/report-write";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { parseReportActionData, REPORT_ACTIONS } from "#shared/utils/report-review";
import { defineRouteMeta } from "nitro";
import { readBody } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "postGuildsGuildReportsReportAction",
		description:
			"`POST /api/guilds/:guild/reports/:report/action`: takes an action on the reported member and closes the report, through the bot's `POST /guilds/:guild/reports/:report/action`, as the `Take Action` button of the report does. The message of the report in Discord is closed too. Only the moderator level. Answers the bot's `{ caseId, warnings }`; a refusal is `{ code }`: 400 `invalid`, 403 `forbidden`, 404 `notFound`, 409 `closed`, 422 `refused` with the bot's reason in `errors`, 502 `unavailable`.",
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{ name: "guild", in: "path", required: true, schema: { type: "string" } },
			{ name: "report", in: "path", required: true, schema: { type: "string" } },
		],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						required: ["action"],
						properties: {
							action: { type: "string", enum: [...REPORT_ACTIONS] },
							duration: { type: "string", maxLength: 32 },
							reason: { type: "string", maxLength: 500 },
							staffNote: { type: ["string", "null"], maxLength: 1000 },
							notify: { type: "boolean" },
							deleteMessage: { type: "boolean" },
						},
					},
				},
			},
			description: "Validated by parseReportActionData.",
		},
		responses: {
			"200": { description: "The case and what the bot could not carry out" },
			"400": { description: "Bad Request" },
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"404": { description: "Not Found" },
			"409": { description: "Conflict" },
			"422": { description: "Unprocessable Entity" },
			"429": { description: "Too Many Requests" },
			"502": { description: "Bad Gateway" },
		},
	},
});

export default defineWrappedResponseHandler(
	async (event) => {
		const { guild, member } = useManagedGuild(event);
		const report = readReportParam(event);

		const parsed = parseReportActionData(await readBody(event));
		if (parsed.errors) {
			throwInvalidReportBody(parsed.errors);
		}

		const outcome = await botApiFetch<ReportReviewOutcome>(
			member.user.id,
			`/guilds/${guild.id}/reports/${report}/action`,
			{ body: { ...parsed.data }, method: "POST" },
		).catch(throwReportBotRefusal);

		auditReportClosed(event, report, {
			action: parsed.data.action,
			caseId: outcome.caseId,
			status: "Actioned",
		});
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

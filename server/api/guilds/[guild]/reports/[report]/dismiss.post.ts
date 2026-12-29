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
import { parseReportDismissData } from "#shared/utils/report-review";
import { defineRouteMeta } from "nitro";
import { readBody } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "postGuildsGuildReportsReportDismiss",
		description:
			"`POST /api/guilds/:guild/reports/:report/dismiss`: closes a report with no action, through the bot's `POST /guilds/:guild/reports/:report/dismiss`, as the `Dismiss` button of the report does. The body may be empty; `deleteMessage` deletes the reported message and `blockReporter` stops who reported from reporting again. Only the moderator level. Answers the bot's `{ caseId, warnings }`; a refusal is `{ code }`: 400 `invalid`, 403 `forbidden`, 404 `notFound`, 409 `closed`, 502 `unavailable`.",
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{ name: "guild", in: "path", required: true, schema: { type: "string" } },
			{ name: "report", in: "path", required: true, schema: { type: "string" } },
		],
		requestBody: {
			required: false,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							deleteMessage: { type: "boolean" },
							blockReporter: { type: "boolean" },
						},
					},
				},
			},
			description: "Validated by parseReportDismissData.",
		},
		responses: {
			"200": { description: "What the bot could not carry out" },
			"400": { description: "Bad Request" },
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"404": { description: "Not Found" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
			"502": { description: "Bad Gateway" },
		},
	},
});

export default defineWrappedResponseHandler(
	async (event) => {
		const { guild, member } = useManagedGuild(event);
		const report = readReportParam(event);

		// Dismissing without a body is fine, but a body that is not JSON is refused, not read as empty.
		const hasBody =
			Number(event.req.headers.get("content-length") ?? 0) > 0 ||
			event.req.headers.has("transfer-encoding");
		const parsed = parseReportDismissData(hasBody ? await readBody(event) : null);
		if (parsed.errors) {
			throwInvalidReportBody(parsed.errors);
		}

		const outcome = await botApiFetch<ReportReviewOutcome>(
			member.user.id,
			`/guilds/${guild.id}/reports/${report}/dismiss`,
			{ body: { ...parsed.data }, method: "POST" },
		).catch(throwReportBotRefusal);

		auditReportClosed(event, report, { action: null, caseId: null, status: "Dismissed" });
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

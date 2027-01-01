import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	auditVerificationRuleChange,
	authorizeVerificationManager,
	readVerificationRowParam,
	throwVerificationRuleError,
} from "#server/utils/verification/route";
import { deleteVerificationRule } from "#server/utils/verification/rules";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "deleteGuildsGuildVerificationRulesRule",
		description:
			'`DELETE /api/guilds/:guild/verification/rules/:rule`: deletes a rule. The rows of the queue it stopped keep its name. Answers 204; 404 `{ code: "unknown" }`.',
		security: [{ secureSession: [] }, { localSession: [] }],
		responses: {
			"204": { description: "No Content" },
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

/**
 * `DELETE /api/guilds/:guild/verification/rules/:rule`: deletes a rule. The rows
 * of the queue it stopped keep its name. Answers 204; 404 `{ code: "unknown" }`.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const ruleId = readVerificationRowParam(event, "rule");

		const rule = await deleteVerificationRule(guild.id, ruleId).catch(
			throwVerificationRuleError,
		);

		auditVerificationRuleChange(event, rule, null, rule.name);
		event.res.status = 204;
		return null;
	},
	{
		auth: true,
		authorize: authorizeVerificationManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(1) },
	},
);

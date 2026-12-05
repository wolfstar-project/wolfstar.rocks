import {
	auditAutoModerationRuleChange,
	authorizeAutoModerationManager,
	throwAutoModerationRuleError,
} from "#server/utils/automod/route";
import { deleteAutoModerationRule } from "#server/utils/automod/rules";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";
import { getRouterParam, setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "deleteGuildsGuildAutomodRulesRule",
		description: "`DELETE /api/guilds/:guild/automod/rules/:rule`: deletes a rule.",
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

/** `DELETE /api/guilds/:guild/automod/rules/:rule`: deletes a rule. */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const ruleId = getRouterParam(event, "rule") ?? "";

		const rule = await deleteAutoModerationRule(guild.id, ruleId).catch(
			throwAutoModerationRuleError,
		);

		auditAutoModerationRuleChange(event, rule, null, rule.name);
		setResponseStatus(event, 204);
		return null;
	},
	{
		auth: true,
		authorize: authorizeAutoModerationManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(1) },
	},
);

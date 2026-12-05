import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	auditWarnThresholdChange,
	authorizeWarnThresholdManager,
	clearWarnThreshold,
	readCountParam,
	throwWarnThresholdError,
} from "#server/utils/warn-thresholds";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";
import { setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "deleteGuildsGuildWarnThresholdsCount",
		description:
			"`DELETE /api/guilds/:guild/warn-thresholds/:count`: removes what happens at a number of warnings.",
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

/** `DELETE /api/guilds/:guild/warn-thresholds/:count`: removes what happens at a number of warnings. */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const count = readCountParam(event);

		const before = await clearWarnThreshold(guild.id, count).catch(throwWarnThresholdError);

		auditWarnThresholdChange(event, { after: null, before }, count);
		setResponseStatus(event, 204);
		return null;
	},
	{
		auth: true,
		authorize: authorizeWarnThresholdManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(1) },
	},
);

import { readFreshSettings } from "#server/database";
import { authorizeAutoModerationManager } from "#server/utils/automod/route";
import { readAutoModerationRules } from "#server/utils/automod/rules";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { createConfigurationFile } from "#server/utils/settings-transfer/format";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { ConfigurationFileName } from "#shared/utils/settings-transfer";
import { defineRouteMeta } from "nitro";
import { setHeader } from "nitro/h3";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildSettingsExport",
		description:
			"`GET /api/guilds/:guild/settings/export`: the settings that do not depend on the guild and its auto-moderation rules, in the file the bot's `/settings server export` writes.",
		security: [{ secureSession: [] }, { localSession: [] }],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								version: { type: "number" },
								exportedAt: { type: "string" },
								settings: { type: "object" },
								automod: {
									type: "object",
									properties: {
										rules: { type: "array", items: { type: "object" } },
									},
								},
							},
						},
					},
				},
			},
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

/**
 * `GET /api/guilds/:guild/settings/export`: the settings that do not depend on
 * the guild and its auto-moderation rules, in the file the bot's
 * `/settings server export` writes.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);

		// A backup made of a stale copy would undo, once restored, what the bot or
		// another instance of the dashboard saved since this process last read.
		const [settings, rules] = await Promise.all([
			readFreshSettings(guild.id),
			readAutoModerationRules(guild.id),
		]);

		setHeader(event, "content-disposition", `attachment; filename="${ConfigurationFileName}"`);
		return createConfigurationFile(settings, rules);
	},
	{
		auth: true,
		authorize: authorizeAutoModerationManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 5, window: seconds(10) },
	},
);

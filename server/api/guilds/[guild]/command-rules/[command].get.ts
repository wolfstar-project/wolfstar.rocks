import { readFreshSettings } from "#server/database";
import { getCommandRuleParam } from "#server/utils/command-rules/command";
import { authorizeGuildManager, useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { readCommandRuleState } from "#shared/utils/command-rules";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildCommandRulesCommand",
		description:
			"`GET /api/guilds/:guild/command-rules/:command`: whether the command is on, its rule, and the revision a save sends back. Read from the database rather than this process's cache, since the bot's `/commands` writes them too.",
		security: [{ secureSession: [] }, { localSession: [] }],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								command: { type: "string" },
								enabled: { type: "boolean" },
								onlyAllowed: { type: "boolean" },
								rule: {
									type: "object",
									properties: {
										command: { type: "string" },
										allowedChannels: {
											type: "array",
											items: { type: "string" },
										},
										ignoredChannels: {
											type: "array",
											items: { type: "string" },
										},
										allowedRoles: { type: "array", items: { type: "string" } },
										ignoredRoles: { type: "array", items: { type: "string" } },
										allowedUsers: { type: "array", items: { type: "string" } },
										ignoredUsers: { type: "array", items: { type: "string" } },
									},
								},
								revision: { type: "number" },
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
 * `GET /api/guilds/:guild/command-rules/:command`: whether the command is on,
 * its rule, and the revision a save sends back. Read from the database rather
 * than this process's cache, since the bot's `/commands` writes them too.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const command = getCommandRuleParam(event);
		return readCommandRuleState(await readFreshSettings(guild.id), command, guild.id);
	},
	{
		auth: true,
		authorize: authorizeGuildManager("Insufficient permissions to read command rules"),
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

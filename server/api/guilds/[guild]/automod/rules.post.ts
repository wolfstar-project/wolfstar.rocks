import { checkAutoModerationLogChannel } from "#server/utils/automod/log-channel";
import {
	auditAutoModerationRuleChange,
	authorizeAutoModerationManager,
	throwAutoModerationRuleError,
	throwInvalidLogChannel,
	throwInvalidRuleBody,
} from "#server/utils/automod/route";
import { createAutoModerationRule } from "#server/utils/automod/rules";
import { parseAutoModerationRulePatch } from "#server/utils/automod/validation";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { isAutoModerationRuleType } from "#shared/utils/automod-rules";
import { defineRouteMeta } from "nitro";
import { readBody, setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "postGuildsGuildAutomodRules",
		description:
			"`POST /api/guilds/:guild/automod/rules`: creates a rule. The body has the `name` and the `type` of the rule, and whatever else it does not take the default of.",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							name: { type: "string" },
							enabled: { type: "boolean" },
							softAction: { type: "integer" },
							hardAction: {
								enum: [
									"None",
									"Warning",
									"Mute",
									"Kick",
									"Softban",
									"Ban",
									"VoiceKick",
								],
							},
							hardActionDuration: {},
							escalation: {},
							escalationDuration: {},
							response: {},
							logChannelId: { type: ["string", "null"] },
							options: { type: "object" },
							type: {
								enum: [
									"Attachments",
									"Capitals",
									"Characters",
									"Duplicates",
									"Emojis",
									"ImageSpam",
									"Invites",
									"Links",
									"LinksCooldown",
									"MaskedLinks",
									"MassMentions",
									"MentionsCooldown",
									"MessageDuplicates",
									"MessageSpam",
									"Newlines",
									"Phishing",
									"Polls",
									"Spoilers",
									"Stickers",
									"StickersCooldown",
									"Words",
									"Zalgo",
								],
							},
						},
						required: ["name", "type"],
					},
				},
			},
			description: "Validated by parseAutoModerationRulePatch.",
		},
		responses: {
			"201": {
				description: "Created",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								id: { type: "string" },
								guildId: { type: "string" },
								name: { type: "string" },
								type: { type: "string" },
								enabled: { type: "boolean" },
								softAction: { type: "number" },
								hardAction: { type: "string" },
								hardActionDuration: {
									anyOf: [{ type: "null" }, { type: "number" }],
								},
								thresholdMaximum: { type: "number" },
								thresholdDuration: { type: "number" },
								ignoredRoles: { type: "array", items: { type: "string" } },
								ignoredChannels: { type: "array", items: { type: "string" } },
								options: { type: "object" },
								escalation: { type: "array", items: { type: "object" } },
								escalationDuration: { type: "number" },
								response: { anyOf: [{ type: "null" }, { type: "string" }] },
								logChannelId: { anyOf: [{ type: "null" }, { type: "string" }] },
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
 * `POST /api/guilds/:guild/automod/rules`: creates a rule. The body has the
 * `name` and the `type` of the rule, and whatever else it does not take the
 * default of.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);

		const body: unknown = await readBody(event);
		const { name, type } = (typeof body === "object" && body !== null ? body : {}) as {
			name?: unknown;
			type?: unknown;
		};
		if (typeof name !== "string") throwInvalidRuleBody(["name: Expected a string."]);
		if (!isAutoModerationRuleType(type)) throwInvalidRuleBody(["type: Unknown type of rule."]);

		const parsed = parseAutoModerationRulePatch(type, body);
		if (parsed.errors) throwInvalidRuleBody(parsed.errors);

		const channelError = await checkAutoModerationLogChannel(guild, parsed.data.logChannelId);
		if (channelError !== null) throwInvalidLogChannel(channelError);

		const { name: _name, ...data } = parsed.data;
		const rule = await createAutoModerationRule(guild.id, name, type, data).catch(
			throwAutoModerationRuleError,
		);

		auditAutoModerationRuleChange(event, null, rule, rule.name);
		setResponseStatus(event, 201);
		return rule;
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

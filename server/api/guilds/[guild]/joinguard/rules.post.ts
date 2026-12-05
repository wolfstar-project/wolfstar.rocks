import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	auditJoinGuardRuleChange,
	authorizeJoinGuardManager,
	parseJoinGuardInput,
	throwJoinGuardRuleError,
} from "#server/utils/join-guard/route";
import { createJoinGuardRule } from "#server/utils/join-guard/rules";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { JoinGuardRuleFieldsSchema } from "#shared/schemas/join-guard";
import { defineRouteMeta } from "nitro";
import { readBody, setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "postGuildsGuildJoinguardRules",
		description:
			'`POST /api/guilds/:guild/joinguard/rules`: creates a rule. The body is a `JoinGuardRuleInput`; the fields it leaves out take the bot\'s defaults. Answers 201 with the rule; 400 `{ code: <problem>, problem }` for a rule the bot could not run (a `JoinGuardRuleProblem`) or `{ code: "invalid", errors }` for a field of the wrong type, 400 `{ code: "limit" }` past 10 rules, 409 `{ code: "nameTaken" }` for a name another rule has, whatever its case.',
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							name: { type: "string", maxLength: 1000 },
							enabled: { type: "boolean", default: true },
							accountAgeMax: {
								anyOf: [{ type: "number" }, { type: "null" }],
								default: null,
							},
							defaultAvatar: { type: "boolean", default: false },
							generatedName: { type: "boolean", default: false },
							nameContains: {
								anyOf: [{ type: "string", maxLength: 1000 }, { type: "null" }],
								default: null,
							},
							unverifiedBot: { type: "boolean", default: false },
							sendToCheckpoint: { type: "boolean", default: false },
							roleId: {
								anyOf: [{ type: "string" }, { type: "null" }],
								default: null,
							},
							directMessage: { type: "boolean", default: false },
							alertChannelId: {
								anyOf: [{ type: "string" }, { type: "null" }],
								default: null,
							},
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
						},
						required: ["name"],
					},
				},
			},
			description: "Validated by JoinGuardRuleFieldsSchema.",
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
								createdAt: { type: "number" },
								name: { type: "string" },
								enabled: { type: "boolean" },
								accountAgeMax: { anyOf: [{ type: "null" }, { type: "number" }] },
								defaultAvatar: { type: "boolean" },
								generatedName: { type: "boolean" },
								nameContains: { anyOf: [{ type: "null" }, { type: "string" }] },
								unverifiedBot: { type: "boolean" },
								sendToCheckpoint: { type: "boolean" },
								roleId: { anyOf: [{ type: "null" }, { type: "string" }] },
								directMessage: { type: "boolean" },
								alertChannelId: { anyOf: [{ type: "null" }, { type: "string" }] },
								hardAction: { anyOf: [{ type: "null" }, { type: "string" }] },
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
 * `POST /api/guilds/:guild/joinguard/rules`: creates a rule. The body is a
 * `JoinGuardRuleInput`; the fields it leaves out take the bot's defaults.
 * Answers 201 with the rule; 400 `{ code: <problem>, problem }` for a rule the
 * bot could not run (a `JoinGuardRuleProblem`) or `{ code: "invalid", errors }`
 * for a field of the wrong type, 400 `{ code: "limit" }` past 10 rules, 409
 * `{ code: "nameTaken" }` for a name another rule has, whatever its case.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const input = parseJoinGuardInput(JoinGuardRuleFieldsSchema, await readBody(event));

		const rule = await createJoinGuardRule(guild.id, input).catch(throwJoinGuardRuleError);

		auditJoinGuardRuleChange(event, null, rule, rule.name);
		setResponseStatus(event, 201);
		return rule;
	},
	{
		auth: true,
		authorize: authorizeJoinGuardManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(1) },
	},
);

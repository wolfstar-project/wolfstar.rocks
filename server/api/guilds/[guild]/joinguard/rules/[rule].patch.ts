import type { JoinGuardRule } from "#shared/utils/join-guard";
import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	auditJoinGuardRuleChange,
	authorizeJoinGuardManager,
	parseJoinGuardInput,
	readJoinGuardRowParam,
	throwJoinGuardRuleError,
} from "#server/utils/join-guard/route";
import { updateJoinGuardRule } from "#server/utils/join-guard/rules";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { JoinGuardRulePatchSchema } from "#shared/schemas/join-guard";
import { defineRouteMeta } from "nitro";
import { readBody } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "patchGuildsGuildJoinguardRulesRule",
		description:
			'`PATCH /api/guilds/:guild/joinguard/rules/:rule`: edits a rule. The body has the fields that change; the rule they make with the others is checked whole. Answers the rule; 404 `{ code: "unknown" }`, and the refusals of `POST`.',
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							name: { type: "string", maxLength: 1000 },
							enabled: { type: "boolean" },
							accountAgeMax: { anyOf: [{ type: "number" }, { type: "null" }] },
							defaultAvatar: { type: "boolean" },
							generatedName: { type: "boolean" },
							nameContains: {
								anyOf: [{ type: "string", maxLength: 1000 }, { type: "null" }],
							},
							unverifiedBot: { type: "boolean" },
							sendToCheckpoint: { type: "boolean" },
							roleId: { anyOf: [{ type: "string" }, { type: "null" }] },
							directMessage: { type: "boolean" },
							alertChannelId: { anyOf: [{ type: "string" }, { type: "null" }] },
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
					},
				},
			},
			description: "Validated by JoinGuardRulePatchSchema.",
		},
		responses: {
			"200": {
				description: "OK",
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
 * `PATCH /api/guilds/:guild/joinguard/rules/:rule`: edits a rule. The body has
 * the fields that change; the rule they make with the others is checked whole.
 * Answers the rule; 404 `{ code: "unknown" }`, and the refusals of `POST`.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const ruleId = readJoinGuardRowParam(event, "rule");
		const patch = parseJoinGuardInput(JoinGuardRulePatchSchema, await readBody(event));

		const change = await updateJoinGuardRule(guild.id, ruleId, patch).catch(
			throwJoinGuardRuleError,
		);

		if (change.changed.length > 0) {
			const pick = (rule: JoinGuardRule) =>
				Object.fromEntries(change.changed.map((key) => [key, rule[key]]));
			auditJoinGuardRuleChange(
				event,
				pick(change.before),
				pick(change.after),
				change.before.name,
			);
		}

		return change.after;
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

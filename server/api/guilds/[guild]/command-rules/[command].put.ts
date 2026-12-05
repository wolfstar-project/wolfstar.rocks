import type { CommandRule, CommandRuleSaved } from "#shared/utils/command-rules";
import type { H3Event } from "nitro/h3";
import { writeSettingsTransaction } from "#server/database";
import { compactSettingsChanges } from "#server/utils/audit/patch-to-changes";
import { findRuledCommand, getCommandRuleParam } from "#server/utils/command-rules/command";
import {
	assertCommandSettingsUnchanged,
	commandRuleConflict,
} from "#server/utils/command-rules/write";
import { authorizeGuildManager, useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { guildAudit } from "#shared/audit/actions";
import { commandRuleErrors } from "#shared/errors";
import { CommandRulePutSchema } from "#shared/schemas/command-rules";
import {
	COMMAND_RULE_LISTS,
	EVERY_COMMAND,
	PROTECTED_COMMANDS,
	findCommandRule,
	readCommandRuleState,
	readCommandRules,
	writeCommandRule,
	type CommandRuleSettings,
} from "#shared/utils/command-rules";
import { useLogger, withAuditMethods } from "evlog";
import { defineRouteMeta } from "nitro";
import { readValidatedBody } from "nuxt/server";
import { parse } from "valibot";

defineRouteMeta({
	openAPI: {
		operationId: "putGuildsGuildCommandRulesCommand",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							revision: { type: "integer", minimum: 0, maximum: 4294967295 },
							enabled: { type: "boolean" },
							onlyAllowed: { type: "boolean" },
							allowedChannels: {
								type: "array",
								items: { type: "string" },
								maxItems: 500,
							},
							ignoredChannels: {
								type: "array",
								items: { type: "string" },
								maxItems: 500,
							},
							allowedRoles: {
								type: "array",
								items: { type: "string" },
								maxItems: 500,
							},
							ignoredRoles: {
								type: "array",
								items: { type: "string" },
								maxItems: 500,
							},
							allowedUsers: {
								type: "array",
								items: { type: "string" },
								maxItems: 500,
							},
							ignoredUsers: {
								type: "array",
								items: { type: "string" },
								maxItems: 500,
							},
						},
						required: [
							"revision",
							"enabled",
							"onlyAllowed",
							"allowedChannels",
							"ignoredChannels",
							"allowedRoles",
							"ignoredRoles",
							"allowedUsers",
							"ignoredUsers",
						],
					},
				},
			},
			description: "Validated by CommandRulePutSchema.",
		},
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								commandsDisabled: { type: "array", items: { type: "string" } },
								commandsRestrictions: { type: "array", items: {} },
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

function ruleOf(settings: CommandRuleSettings, command: string, guildId: string): CommandRule {
	return findCommandRule(readCommandRules(settings.commandsRestrictions, guildId), command);
}

/**
 * What the audit row records of a save: what changed of `commandsDisabled` and
 * of the lists of the command's rule, by its name, so the change reads as the
 * lists that changed rather than as the positions the bot's column moved them
 * to. `auditDiff` replaces every array it meets, so the unchanged ones are
 * left out here.
 */
function auditedChanges(
	before: CommandRuleSettings,
	after: CommandRuleSettings,
	command: string,
	guildId: string,
): { before: Record<string, unknown>; after: Record<string, unknown> } {
	const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
	const result = { before: {} as Record<string, unknown>, after: {} as Record<string, unknown> };
	if (!same(before.commandsDisabled, after.commandsDisabled)) {
		result.before.commandsDisabled = [...before.commandsDisabled];
		result.after.commandsDisabled = [...after.commandsDisabled];
	}

	const ruleBefore = ruleOf(before, command, guildId);
	const ruleAfter = ruleOf(after, command, guildId);
	const lists = COMMAND_RULE_LISTS.filter((list) => !same(ruleBefore[list], ruleAfter[list]));
	if (lists.length > 0) {
		result.before.commandsRestrictions = {
			[command]: Object.fromEntries(lists.map((list) => [list, ruleBefore[list]])),
		};
		result.after.commandsRestrictions = {
			[command]: Object.fromEntries(lists.map((list) => [list, ruleAfter[list]])),
		};
	}
	return result;
}

function deniedProtected(event: H3Event, command: string): void {
	const { guild, member } = useManagedGuild(event);
	withAuditMethods(useLogger(event)).audit(
		guildAudit.SETTINGS_ACCESS_DENIED({
			actor: { type: "user", id: member.user.id, displayName: member.user.username },
			target: { type: "guild", id: guild.id },
			outcome: "denied",
			reason: `The ${command} command cannot be disabled or ruled`,
		}),
	);
}

/**
 * `PUT /api/guilds/:guild/command-rules/:command`: turns a command on or off
 * and sets the lists of its rule, as the bot's `/commands` saves them
 * (`interaction-handlers/commands.ts`). `:command` may be `*`, the rule of
 * every command, whose status stays what `/commands` set: the dashboard does
 * not turn every command off. A save whose revision is not the stored one is
 * refused, since it would undo what someone saved since the editor opened.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<CommandRuleSaved> => {
		const { guild, member } = useManagedGuild(event);
		const command = getCommandRuleParam(event);
		const body = await readValidatedBody(event, (value) => parse(CommandRulePutSchema, value));
		const every = command === EVERY_COMMAND;

		const { known, guarded } = every
			? { known: true, guarded: false }
			: await findRuledCommand(command);
		if (!known) {
			throw commandRuleErrors.UNKNOWN_COMMAND({
				why: `WolfStar has no command named ${command}`,
			});
		}
		if (guarded || PROTECTED_COMMANDS.has(command)) {
			deniedProtected(event, command);
			throw commandRuleErrors.PROTECTED({
				why: `${command} is how the other commands are turned back on`,
			});
		}

		using trx = await writeSettingsTransaction(guild.id);
		if (readCommandRuleState(trx.settings, command, guild.id).revision !== body.revision) {
			throw commandRuleConflict();
		}

		const before: CommandRuleSettings = {
			commandsDisabled: [...trx.settings.commandsDisabled],
			commandsRestrictions: trx.settings.commandsRestrictions,
		};
		const edit = every
			? { ...body, enabled: !before.commandsDisabled.includes(command) }
			: body;
		await trx
			.write(writeCommandRule(trx.settings, command, edit, guild.id))
			.submit(undefined, assertCommandSettingsUnchanged(guild.id, before));
		const changes = auditedChanges(before, trx.settings, command, guild.id);

		withAuditMethods(useLogger(event)).audit(
			guildAudit.SETTINGS_UPDATE({
				actor: { type: "user", id: member.user.id, displayName: member.user.username },
				target: { type: "guild", id: guild.id },
				outcome: "success",
				changes: compactSettingsChanges(changes.before, changes.after),
			}),
		);

		return {
			...readCommandRuleState(trx.settings, command, guild.id),
			commandsDisabled: [...trx.settings.commandsDisabled],
			commandsRestrictions: [...trx.settings.commandsRestrictions],
		};
	},
	{
		auth: true,
		authorize: authorizeGuildManager("Insufficient permissions to change command rules"),
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 5, window: seconds(10) },
	},
);

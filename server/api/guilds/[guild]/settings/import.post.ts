import type { ConfigurationImportResponse } from "#shared/utils/settings-transfer";
import { readSettings } from "#server/database";
import { compactSettingsChanges } from "#server/utils/audit/patch-to-changes";
import { authorizeAutoModerationManager } from "#server/utils/automod/route";
import { readAutoModerationRules } from "#server/utils/automod/rules";
import { eligibleSettings } from "#server/utils/experiments";
import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	applyConfigurationImport,
	ConfigurationImportStaleError,
} from "#server/utils/settings-transfer/apply";
import { parseConfigurationFile } from "#server/utils/settings-transfer/parse";
import {
	planConfigurationImport,
	summarizeConfigurationPlan,
} from "#server/utils/settings-transfer/plan";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { guildAudit } from "#shared/audit/actions";
import { ConfigurationImportSchema } from "#shared/schemas";
import { MaximumAutoModerationRules } from "#shared/utils/automod-rules";
import { isGatedSetting } from "#shared/utils/experiments";
import { getNoticesDigest } from "#shared/utils/settings-transfer";
import { createError, useLogger, withAuditMethods } from "evlog";
import { defineRouteMeta } from "nitro";
import { readValidatedBody } from "nuxt/server";
import { parse } from "valibot";

defineRouteMeta({
	openAPI: {
		operationId: "postGuildsGuildSettingsImport",
		description:
			"`POST /api/guilds/:guild/settings/import`: reads a file of the settings and the auto-moderation rules of a guild. Without `apply` nothing is written and the answer is what the file would change, or everything that is wrong in it; with it, what the file says is written in one transaction, worked out again from what the database has by then.",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							text: { type: "string", maxLength: 1048576 },
							apply: { type: "boolean" },
							noticesDigest: { type: "string", maxLength: 16 },
						},
						required: ["text"],
					},
				},
			},
			description: "Validated by ConfigurationImportSchema.",
		},
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							anyOf: [
								{
									type: "object",
									properties: {
										ok: { type: "boolean" },
										issues: { type: "array", items: { type: "object" } },
									},
								},
								{
									type: "object",
									properties: {
										ok: { type: "boolean" },
										applied: { type: "boolean" },
										preview: { type: "object" },
									},
								},
								{
									type: "object",
									properties: {
										ok: { type: "boolean" },
										applied: { type: "boolean" },
										preview: { type: "object" },
										settings: { type: "object" },
										rules: { type: "array", items: { type: "object" } },
									},
								},
							],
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
 * `POST /api/guilds/:guild/settings/import`: reads a file of the settings and
 * the auto-moderation rules of a guild. Without `apply` nothing is written and
 * the answer is what the file would change, or everything that is wrong in it;
 * with it, what the file says is written in one transaction, worked out again
 * from what the database has by then.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<ConfigurationImportResponse> => {
		const { guild, member } = useManagedGuild(event);
		const body = await readValidatedBody(event, (value) =>
			parse(ConfigurationImportSchema, value),
		);

		const rules = await readAutoModerationRules(guild.id);
		const parsed = parseConfigurationFile(body.text, rules);
		if (!parsed.ok) return { ok: false, issues: parsed.issues };

		// A file made on a server that is in an experiment of Ring cannot turn it on
		// here: the setting is left as it is, as `settings.patch` would refuse it,
		// and named with the ones the dashboard does not manage.
		const eligible = new Set(await eligibleSettings(guild.id));
		const isLeftOut = ({ key, value }: (typeof parsed.value.settings)[number]) =>
			isGatedSetting(key) && value === true && !eligible.has(key);
		parsed.value.unsupported.push(
			...parsed.value.settings
				.filter((setting) => isLeftOut(setting))
				.map(({ name }) => name),
		);
		parsed.value.settings = parsed.value.settings.filter((setting) => !isLeftOut(setting));

		if (!body.apply) {
			const plan = planConfigurationImport(await readSettings(guild.id), rules, parsed.value);
			return {
				ok: true,
				applied: false,
				preview: summarizeConfigurationPlan(plan, parsed.value),
			};
		}

		// Read again against the server as it is now: what the preview showed is
		// what was confirmed, so a notice it did not show means the server changed.
		if (
			body.noticesDigest !== undefined &&
			getNoticesDigest(parsed.value.notices) !== body.noticesDigest
		) {
			throw createError({
				message: "The server changed while the file was being read",
				status: 409,
				why: "Reading the file again does not leave out what the preview did",
				fix: "Read the file again",
			});
		}

		const applied = await applyConfigurationImport(guild, parsed.value).catch(
			(error: unknown) => {
				if (!(error instanceof ConfigurationImportStaleError)) throw error;
				throw createError({
					message: "The server changed while the file was being read",
					status: 409,
					why:
						error.reason === "ruleLimit"
							? `The rules the file adds would take the server past ${MaximumAutoModerationRules} rules by now`
							: "A list of a rule of the file is longer than the server allows by now",
					fix: "Read the file again",
				});
			},
		);

		const preview = summarizeConfigurationPlan(applied.plan, parsed.value);
		if (!applied.plan.isEmpty) {
			withAuditMethods(useLogger(event)).audit(
				guildAudit.SETTINGS_UPDATE({
					actor: { type: "user", id: member.user.id, displayName: member.user.username },
					target: { type: "guild", id: guild.id },
					outcome: "success",
					changes: compactSettingsChanges(applied.audit.before, applied.audit.after),
				}),
			);
		}

		return {
			ok: true,
			applied: true,
			preview,
			settings: applied.settings,
			rules: applied.rules,
		};
	},
	{
		auth: true,
		authorize: authorizeAutoModerationManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(5) },
	},
);

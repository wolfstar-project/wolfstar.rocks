import type { ReadonlyGuildData } from "#server/database";
import { serializeSettings, writeSettingsTransaction } from "#server/database";
import { parseSettingsChanges } from "#server/database/settings/validation";
import { auditAntiNukeDenial } from "#server/utils/anti-nuke/route";
import { antiNukeWriteCheck } from "#server/utils/anti-nuke/write";
import { compactSettingsChanges } from "#server/utils/audit/patch-to-changes";
import {
	assertCanEditDashboardAccess,
	assertKeepsDashboardAccess,
} from "#server/utils/dashboard-access";
import { getGuild, getCurrentMember, canManage } from "#server/utils/discord/index";
import { assertExperimentsEligible } from "#server/utils/experiments";
import { assertHoneypotIsUsable } from "#server/utils/honeypot/permissions";
import { getGuildParam } from "#server/utils/shared";
import { assertVerificationRolesManageable } from "#server/utils/verification/roles";
import { assertVerificationRolesDiffer } from "#server/utils/verification/settings";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { guildAudit } from "#shared/audit/actions";
import { SettingsUpdateSchema } from "#shared/schemas";
import { isNullOrUndefined, isNullishOrEmpty } from "@sapphire/utilities";
import { createError, useLogger, withAuditMethods } from "evlog";
import { defineRouteMeta } from "nitro";
import { readValidatedBody } from "nuxt/server";
import { parse } from "valibot";

defineRouteMeta({
	openAPI: {
		operationId: "patchGuildsGuildSettings",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							data: {
								type: "array",
								items: {
									type: "array",
									prefixItems: [{ type: "string" }, {}],
									minItems: 2,
								},
							},
						},
					},
				},
			},
			description: "Validated by SettingsUpdateSchema.",
		},
		responses: {
			"200": { description: "OK", content: { "text/plain": { schema: { type: "string" } } } },
			"400": { description: "Bad Request" },
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"404": { description: "Not Found" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

export default defineWrappedResponseHandler(
	async (event) => {
		const log = withAuditMethods(useLogger(event));

		const guildId = getGuildParam(event);
		log.set({ guild: { id: guildId } });

		const body = await readValidatedBody(event, (body) => parse(SettingsUpdateSchema, body));

		if (isNullOrUndefined(body) || isNullOrUndefined(body.data)) {
			throw createError({
				message: "Invalid request body or missing data",
				status: 400,
				why: "The request body is missing or does not contain a 'data' field",
				fix: "Send a JSON body with a 'data' array of [key, value] tuples",
			});
		}

		const { data } = body;

		if (isNullishOrEmpty(data)) {
			throw createError({
				message: "Data array cannot be empty",
				status: 400,
				why: "The 'data' field is present but contains no entries",
				fix: "Provide at least one [key, value] tuple in the data array",
			});
		}

		const guild = await getGuild(guildId);
		if (!guild) {
			throw createError({
				message: "Guild not found",
				status: 404,
				why: `The bot is not a member of guild ${guildId}`,
				fix: "check bot is a member of the guild",
			});
		}

		const member = await getCurrentMember(event, guild.id);
		log.set({ member: { id: member.user.id } });

		try {
			await canManage(guild, member);
		} catch (canManageErr) {
			const status =
				canManageErr instanceof Error && "status" in canManageErr
					? (canManageErr as { status: number }).status
					: null;
			if (status === 403) {
				log.audit(
					guildAudit.SETTINGS_ACCESS_DENIED({
						actor: {
							type: "user",
							id: member.user.id,
							displayName: member.user.username,
						},
						target: { type: "guild", id: guild.id },

						outcome: "denied",
						reason: "Insufficient permissions to manage guild settings",
					}),
				);
			}
			throw canManageErr;
		}

		if (!data.every((entry): entry is [string, unknown] => entry !== undefined)) {
			throw createError({
				message: "Invalid data entries",
				status: 400,
				why: "All data entries must be valid [key, value] tuples",
				fix: "Ensure every entry in the data array is a two-element array",
			});
		}

		const parsed = parseSettingsChanges(data);
		if (parsed.errors) {
			throw createError({
				message: "Invalid settings",
				status: 400,
				why: parsed.errors.join(" "),
				fix: "Send only known setting keys, each with a value of its type",
			});
		}

		const settingsData = parsed.data;
		log.set({ settings: { keysUpdated: Object.keys(settingsData).length } });

		// A setting behind an experiment of Ring is turned on only where Ring has it on.
		try {
			await assertExperimentsEligible(guild.id, settingsData);
		} catch (experimentErr) {
			log.audit(
				guildAudit.SETTINGS_ACCESS_DENIED({
					actor: { type: "user", id: member.user.id, displayName: member.user.username },
					target: { type: "guild", id: guild.id },
					outcome: "denied",
					reason: "Setting behind an experiment the server is not in",
				}),
			);
			throw experimentErr;
		}

		using trx = await writeSettingsTransaction(guild.id);

		// Read inside the transaction, so the check sees what the database has now.
		const { permissionsRoles, permissionsUsers, rolesAdmin } = settingsData;
		try {
			assertCanEditDashboardAccess(guild, member, trx.settings, settingsData);
			if (
				permissionsRoles !== undefined ||
				permissionsUsers !== undefined ||
				rolesAdmin !== undefined
			) {
				// The decision runs the proposed rules and the proposed legacy nodes,
				// with a manager of its own: the guild's cached one holds the saved
				// nodes, and never an unsaved change.
				await assertKeepsDashboardAccess(
					guild,
					member,
					{ ...trx.settings, ...settingsData } as ReadonlyGuildData,
					(target, who, proposed) => canManage(target, who, proposed, true),
				);
			}
		} catch (accessErr) {
			log.audit(
				guildAudit.SETTINGS_ACCESS_DENIED({
					actor: { type: "user", id: member.user.id, displayName: member.user.username },
					target: { type: "guild", id: guild.id },
					outcome: "denied",
					reason:
						accessErr instanceof Error &&
						"why" in accessErr &&
						typeof accessErr.why === "string"
							? accessErr.why
							: "Refused change of the dashboard access rules",
				}),
			);
			throw accessErr;
		}

		// The bot sets the honeypot up from these settings once told of the write:
		// a channel it could not use is refused here, as `/honeypot setup` refuses it.
		await assertHoneypotIsUsable(guild, trx.settings, settingsData);
		// The bot's `manageableRole` serializer refuses one role for both, as this does:
		assertVerificationRolesDiffer(trx.settings, settingsData);
		// And a role it could not give: the pickers list every role of the server.
		await assertVerificationRolesManageable(guild, settingsData);

		const beforeSettings = JSON.parse(serializeSettings(trx.settings)) as Record<
			string,
			unknown
		>;
		// The Anti-Nuke is changed by its owner and its immune users alone, and
		// the immune lists by the owner alone, as the bot applies it to its own
		// commands. The check runs first in the write's transaction, under the
		// Anti-Nuke's lock, on the lists the database holds then: not the ones
		// this page was loaded with, nor the ones read above.
		const antiNukeCheck = antiNukeWriteCheck(
			guild.id,
			Object.keys(settingsData),
			guild.owner_id,
			member.user.id,
		);
		try {
			await trx.write(settingsData).submit(undefined, antiNukeCheck ?? undefined);
		} catch (error) {
			auditAntiNukeDenial(event, error, {
				guildId: guild.id,
				userId: member.user.id,
				username: member.user.username,
			});
		}
		const afterSettings = JSON.parse(serializeSettings(trx.settings)) as Record<
			string,
			unknown
		>;

		log.audit(
			guildAudit.SETTINGS_UPDATE({
				actor: { type: "user", id: member.user.id, displayName: member.user.username },
				target: { type: "guild", id: guild.id },
				outcome: "success",
				// Persist only the fields that changed (with old and new values)
				// instead of the two full settings snapshots
				changes: compactSettingsChanges(beforeSettings, afterSettings),
			}),
		);

		return JSON.stringify(afterSettings);
	},
	{
		auth: true,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(1) },
	},
);

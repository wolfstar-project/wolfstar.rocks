import type { H3Event } from "nitro/h3";
import { compactSettingsChanges } from "#server/utils/audit/patch-to-changes";
import {
	applicationId,
	loadDiscordCommands,
	loadPermissionSet,
} from "#server/utils/command-permissions/discord";
import { checkEditorRequirements } from "#server/utils/command-permissions/requirements";
import { commandPermissionsRest } from "#server/utils/command-permissions/rest";
import { getCurrentToken } from "#server/utils/discord/index";
import { hasCommandPermissionsScope } from "#server/utils/discord/token-scopes";
import { authorizeGuildManager, useManagedGuild } from "#server/utils/guilds/manager";
import { useApi } from "#server/utils/shared";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { guildAudit } from "#shared/audit/actions";
import { commandPermissionErrors } from "#shared/errors";
import { CommandPermissionsPutSchema } from "#shared/schemas/command-permissions";
import {
	assertOverwriteLimit,
	changedRows,
	isAppDefault,
	normalizeOverwrites,
	snapshotOf,
} from "#shared/utils/command-permissions";
import { isSnowflake } from "#shared/utils/snowflake";
import { DiscordAPIError, RateLimitError } from "@discordjs/rest";
import { ApplicationCommandPermissionType } from "discord-api-types/v10";
import { createError, useLogger, withAuditMethods } from "evlog";
import { defineRouteMeta } from "nitro";
import { getRouterParam, readValidatedBody } from "nuxt/server";
import { parse } from "valibot";

defineRouteMeta({
	openAPI: {
		operationId: "putGuildsGuildCommandPermissionsCommand",
		description:
			"`PUT /api/guilds/:guild/command-permissions/:command`: writes a command's whole set to Discord with the user's own token (`:command` may be the application id, the app default). Discord replaces the set on every write, so the write is refused when the set changed since the page read it.",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							snapshot: { type: "string", minLength: 1, maxLength: 16384 },
							permissions: {
								type: "array",
								items: {
									type: "object",
									properties: {
										id: { type: "string", pattern: "^\\d{17,20}$" },
										type: { enum: [1, 2, 3], type: "number" },
										permission: { type: "boolean" },
									},
									required: ["id", "type", "permission"],
								},
								maxItems: 100,
							},
						},
						required: ["snapshot", "permissions"],
					},
				},
			},
			description: "Validated by CommandPermissionsPutSchema.",
		},
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								permissions: { type: "array", items: { type: "object" } },
								snapshot: { type: "string" },
							},
						},
					},
				},
			},
			"400": { description: "Bad Request" },
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

const APP_DEFAULT_NAME = "app default";

function denied(event: H3Event, reason: string): void {
	const { guild, member } = useManagedGuild(event);
	withAuditMethods(useLogger(event)).audit(
		guildAudit.COMMAND_PERMISSIONS_ACCESS_DENIED({
			actor: { type: "user", id: member.user.id, displayName: member.user.username },
			target: { type: "guild", id: guild.id },
			outcome: "denied",
			reason,
		}),
	);
}

/**
 * `PUT /api/guilds/:guild/command-permissions/:command`: writes a command's
 * whole set to Discord with the user's own token (`:command` may be the
 * application id, the app default). Discord replaces the set on every write,
 * so the write is refused when the set changed since the page read it.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild, member } = useManagedGuild(event);
		const commandId = getRouterParam(event, "command");
		if (!isSnowflake(commandId)) {
			throw createError({
				message: "Invalid command id",
				status: 400,
				why: "The command id in the path is not a snowflake",
				fix: "Use the id the command permissions list returned",
			});
		}
		const body = await readValidatedBody(event, (value) =>
			parse(CommandPermissionsPutSchema, value),
		);

		if (!(await hasCommandPermissionsScope(event))) {
			denied(event, "The token lacks applications.commands.permissions.update");
			throw commandPermissionErrors.SCOPE_MISSING();
		}

		const api = useApi();
		const appId = applicationId();
		let commandName = APP_DEFAULT_NAME;
		let requiredPermissions: bigint | null = null;
		if (!isAppDefault(commandId, appId)) {
			const command = (await loadDiscordCommands(api, appId, guild.id)).find(
				(entry) => entry.id === commandId,
			);
			if (!command) {
				throw commandPermissionErrors.UNKNOWN_COMMAND();
			}
			commandName = command.name;
			requiredPermissions =
				command.defaultMemberPermissions === null
					? null
					: BigInt(command.defaultMemberPermissions);
		}

		const rows = normalizeOverwrites(body.permissions);
		assertOverwriteLimit(rows);

		const before = await loadPermissionSet(api, appId, guild.id, commandId);
		if (snapshotOf({ [commandId]: before }) !== body.snapshot) {
			throw commandPermissionErrors.CONFLICT();
		}

		const changed = changedRows(before, rows);
		const channels = changed.some(
			(row) => row.type === ApplicationCommandPermissionType.Channel,
		)
			? await api.guilds.getChannels(guild.id)
			: [];
		const failure = checkEditorRequirements({
			guild,
			member,
			channels,
			rows: changed,
			requiredPermissions,
		});
		if (failure) {
			denied(event, `Editor requirement failed: ${failure.error.code}`);
			throw failure.error();
		}

		const token = await getCurrentToken(event);
		let after: typeof rows;
		try {
			after = (
				await useApi(
					commandPermissionsRest(),
				).applicationCommands.editGuildCommandPermissions(
					token.access_token,
					appId,
					guild.id,
					commandId,
					{ permissions: rows },
				)
			).permissions;
		} catch (error) {
			if (error instanceof RateLimitError) {
				throw commandPermissionErrors.RATE_LIMITED({
					why: `Discord asked to wait ${Math.ceil(error.retryAfter / 1000)} seconds`,
				});
			}
			if (error instanceof DiscordAPIError && error.status === 403) {
				denied(event, "Discord refused the change");
				throw commandPermissionErrors.DISCORD_REFUSED({ why: error.message });
			}
			throw error;
		}

		withAuditMethods(useLogger(event)).audit(
			guildAudit.COMMAND_PERMISSIONS_UPDATE({
				actor: { type: "user", id: member.user.id, displayName: member.user.username },
				target: { type: "guild", id: guild.id },
				outcome: "success",
				changes: compactSettingsChanges(
					{ [commandName]: before },
					{ [commandName]: after },
				),
			}),
		);

		return { permissions: after, snapshot: snapshotOf({ [commandId]: after }) };
	},
	{
		auth: true,
		authorize: authorizeGuildManager("Insufficient permissions to change command permissions"),
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 5, window: seconds(10) },
	},
);

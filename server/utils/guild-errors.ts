import type { H3Event } from "nitro/h3";
import { compactSettingsChanges } from "#server/utils/audit/patch-to-changes";
import { authorizeGuildManager, useManagedGuild } from "#server/utils/guilds/manager";
import { guildAudit } from "#shared/audit/actions";
import { GUILD_ERROR_ID_PATTERN } from "#shared/utils/guild-errors";
import { createError, useLogger, withAuditMethods } from "evlog";
import { getRouterParam } from "nuxt/server";

/**
 * `authorize` hook of the error log routes: who manages the server reads its
 * error log and removes what was fixed. The bot checks the same again.
 */
export const authorizeGuildErrorManager = authorizeGuildManager(
	"Insufficient permissions to read the error log",
);

/** The ID of a failure in the path, refused with 400 when it is not one. */
export function readGuildErrorParam(event: H3Event): string {
	const id = getRouterParam(event, "error") ?? "";
	if (!GUILD_ERROR_ID_PATTERN.test(id)) {
		throw createError({
			message: "Invalid error ID",
			status: 400,
			why: `${JSON.stringify(id)} is not the ID of a failure: 16 hexadecimal characters`,
			fix: "Use the id of an entry of GET /api/guilds/:guild/errors",
		});
	}
	return id;
}

function readBotStatus(error: unknown): number | null {
	// What ofetch throws is a `FetchError`, not a plain object.
	if (typeof error !== "object" || error === null) {
		return null;
	}
	const { status } = error as { status?: unknown };
	return typeof status === "number" ? status : null;
}

/**
 * Answers with what the bot refused: a 403 keeps its status, anything else,
 * the bot being down included, is a 502. A 401 refuses the session the
 * dashboard minted, so the bridge is misconfigured: the hint rides in the
 * cause, which is logged and sent to Sentry, not in the message.
 */
export function throwGuildErrorBotRefusal(error: unknown): never {
	const status = readBotStatus(error);
	const cause = error instanceof Error ? error : new Error(String(error));
	if (status === 403) {
		throw createError({
			cause,
			message: "Only who manages the server reads its error log",
			status: 403,
		});
	}

	throw createError({
		cause:
			status === 401
				? new Error(
						"The bot refused the dashboard's session: check that NUXT_BOT_API_OAUTH_SECRET and NUXT_BOT_API_OAUTH_COOKIE match the bot's OAUTH_SECRET and OAUTH_COOKIE",
					)
				: cause,
		message: "The bot could not be reached",
		status: 502,
		why: "The bot's API did not answer the error log request",
		fix: "Check that the bot is running and that NUXT_PUBLIC_API_BASE_URL points to its API",
	});
}

/**
 * Records in the audit chain that failures were removed from the error log:
 * one, by its ID, or every one (`null`). The error log has no settings key, so
 * it is filed under `errorLog`.
 */
export function auditGuildErrorsRemoved(event: H3Event, id: string | null): void {
	const { guild, member } = useManagedGuild(event);
	const key = id === null ? "errorLog" : `errorLog.${id}`;

	withAuditMethods(useLogger(event)).audit(
		guildAudit.SETTINGS_UPDATE({
			actor: { type: "user", id: member.user.id, displayName: member.user.username },
			target: { type: "guild", id: guild.id },
			outcome: "success",
			changes: compactSettingsChanges({ [key]: "listed" }, {}),
		}),
	);
}

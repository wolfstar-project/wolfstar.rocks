import type { ModerationCaseChange } from "#shared/types/moderation-log";
import type { H3Event } from "nitro/h3";
import { readSettings } from "#server/database/settings/functions";
import { compactSettingsChanges } from "#server/utils/audit/patch-to-changes";
import { memberPermissions } from "#server/utils/discord/admin";
import { authorizeGuildManager, useManagedGuild } from "#server/utils/guilds/manager";
import { isCaseModerator } from "#server/utils/moderation/access";
import { findCaseRow } from "#server/utils/moderation/case-detail";
import { guildAudit } from "#shared/audit/actions";
import { parseCaseReference } from "#shared/utils/case-reference";
import { useLogger, withAuditMethods } from "evlog";
import { createError as createH3Error, getRouterParam } from "nuxt/server";

/**
 * What a route that changes a case answers a refusal with, in the `data.code` of
 * the error: the editor shows the copy of each. Like the codes of the automatic
 * channels, the union is closed and the table below is exhaustive.
 */
type CaseWriteErrorCode = "invalid" | "forbidden" | "notFound" | "unavailable" | "generic";

function caseError(status: number, message: string, data: Record<string, unknown>) {
	return createH3Error({ data, message, statusCode: status, statusMessage: message });
}

/** The case a write is about, named both ways: the ID goes to the bot, the number is what the audit trail files it under. */
export interface CaseTarget {
	id: string;
	number: number;
}

/**
 * The case of the path, which names it by its ID or by its number. A path that
 * is neither, or a case the guild does not have, is a 404; the row is read so
 * the rest of the route holds the ID the bot is asked about, whichever way it
 * was named.
 */
export async function readCaseParam(event: H3Event, guildId: string): Promise<CaseTarget> {
	const reference = parseCaseReference(getRouterParam(event, "case"));
	const row = reference ? await findCaseRow(guildId, reference) : null;
	if (!row) {
		throw caseError(404, "Case not found", { code: "notFound" satisfies CaseWriteErrorCode });
	}
	return { id: row.hash, number: row.id };
}

/** Answers a request whose body the validator refused, one message per field. */
export function throwInvalidCaseBody(errors: readonly string[]): never {
	throw caseError(400, "Invalid case", {
		code: "invalid" satisfies CaseWriteErrorCode,
		errors,
	});
}

const guildManager = authorizeGuildManager("Insufficient permissions to manage the cases");

/**
 * `authorize` hook of the routes that change a case. Opening the dashboard is
 * enough to read cases, but changing one is for the moderator level the bot's
 * `/case` asks for, and the bot checks it again when it runs the request. A
 * refusal is audited, as the settings routes' are.
 */
export async function authorizeCaseModerator(event: H3Event): Promise<void> {
	await guildManager(event);

	const { guild, member } = useManagedGuild(event);
	const allowed = isCaseModerator({
		ownerId: guild.owner_id,
		permissions: memberPermissions(guild, member),
		roleIds: member.roles,
		settings: await readSettings(guild.id),
		userId: member.user.id,
	});
	if (allowed) return;

	withAuditMethods(useLogger(event)).audit(
		guildAudit.SETTINGS_ACCESS_DENIED({
			actor: { type: "user", id: member.user.id, displayName: member.user.username },
			outcome: "denied",
			reason: "Not at the moderator level to change a case",
			target: { type: "guild", id: guild.id },
		}),
	);
	throw caseError(403, "Only moderators can change a case", {
		code: "forbidden" satisfies CaseWriteErrorCode,
	});
}

/** The status and body of an error `$fetch` threw for the bot's API, when it is one. */
function readBotError(error: unknown): { status: number; body: unknown } | null {
	if (typeof error !== "object" || error === null) return null;
	const { status, data } = error as { status?: unknown; data?: unknown };
	return typeof status === "number" ? { status, body: data } : null;
}

/**
 * Answers with what the bot refused: a 400 keeps its messages (`key: message`,
 * the way the dashboard's own validators write them), a 403 and a 404 keep
 * their status, and anything else, the bot being down included, is a 502.
 */
export function throwCaseBotRefusal(error: unknown): never {
	const refusal = readBotError(error);

	if (refusal?.status === 400) {
		const errors = Array.isArray(refusal.body)
			? refusal.body.filter((line): line is string => typeof line === "string")
			: [];
		throwInvalidCaseBody(errors);
	}
	if (refusal?.status === 403) {
		throw caseError(403, "Only moderators can change a case", {
			code: "forbidden" satisfies CaseWriteErrorCode,
		});
	}
	if (refusal?.status === 404) {
		throw caseError(404, "Case not found", { code: "notFound" satisfies CaseWriteErrorCode });
	}
	// A 401 is the bridge to the bot misconfigured: the dashboard's fault, so it
	// rides in the cause, which is logged and sent to Sentry, and not in the message.
	throw createH3Error({
		cause:
			refusal?.status === 401
				? new Error(
						"The bot refused the dashboard's session: check that NUXT_BOT_API_OAUTH_SECRET and NUXT_BOT_API_OAUTH_COOKIE match the bot's OAUTH_SECRET and OAUTH_COOKIE",
					)
				: error,
		data: { code: "unavailable" satisfies CaseWriteErrorCode },
		message: "The bot could not be reached",
		statusCode: 502,
		statusMessage: "The bot could not be reached",
	});
}

/**
 * What the audit chain keeps of a change of a case. The note of the moderators
 * is for the moderators, and the activity feed is read by everyone who opens
 * the dashboard, so its text stays out: the feed only says it was set, edited
 * or removed. The two sides of an edited note differ on purpose, since a diff
 * of two equal values would drop the change.
 */
function auditedValue(change: ModerationCaseChange, side: "before" | "after"): string | null {
	if (change.field !== "staffNote") return change[side];
	if (change[side] === null) return null;
	return side === "after" && change.before !== null ? "(note, edited)" : "(note)";
}

/**
 * Records a change of a case in the audit chain. A case is a row of its own,
 * so its fields are filed under `case.<number>`, as the automatic channels are
 * under `<kind>.<channel>`.
 */
export function auditCaseChange(
	event: H3Event,
	caseId: number,
	changes: readonly ModerationCaseChange[],
): void {
	const { guild, member } = useManagedGuild(event);
	const key = `case.${caseId}`;
	const side = (which: "before" | "after") =>
		Object.fromEntries(changes.map((change) => [change.field, auditedValue(change, which)]));

	withAuditMethods(useLogger(event)).audit(
		guildAudit.SETTINGS_UPDATE({
			actor: { type: "user", id: member.user.id, displayName: member.user.username },
			changes: compactSettingsChanges({ [key]: side("before") }, { [key]: side("after") }),
			outcome: "success",
			target: { type: "guild", id: guild.id },
		}),
	);
}

/** Records that a case was deleted. */
export function auditCaseDeleted(event: H3Event, caseId: number): void {
	const { guild, member } = useManagedGuild(event);
	withAuditMethods(useLogger(event)).audit(
		guildAudit.SETTINGS_UPDATE({
			actor: { type: "user", id: member.user.id, displayName: member.user.username },
			changes: compactSettingsChanges(
				{ [`case.${caseId}`]: { deleted: false } },
				{ [`case.${caseId}`]: { deleted: true } },
			),
			outcome: "success",
			target: { type: "guild", id: guild.id },
		}),
	);
}

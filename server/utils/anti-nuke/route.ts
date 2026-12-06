import type { H3Event } from "nitro/h3";
import { compactSettingsChanges } from "#server/utils/audit/patch-to-changes";
import { authorizeGuildManager, useManagedGuild } from "#server/utils/guilds/manager";
import { guildAudit } from "#shared/audit/actions";
import { antiNukeErrors } from "#shared/errors";
import { isAntiNukeCategory, type AntiNukeCategory } from "#shared/utils/anti-nuke";
import { useLogger, withAuditMethods } from "evlog";
import { createError as createH3Error, getRouterParam } from "nuxt/server";
import { getDotPath, safeParse, type GenericSchema, type InferOutput } from "valibot";

/**
 * `authorize` hook of the Anti-Nuke routes: who asks has to manage the guild of
 * the path, and a refusal is audited. Whether they may change the Anti-Nuke is
 * decided by the write, under its lock: it reads the immune users it needs.
 */
export const authorizeAntiNukeManager = authorizeGuildManager(
	"Insufficient permissions to manage the Anti-Nuke",
);

/** The category of the path, which has to be one the Anti-Nuke counts. */
export function readAntiNukeCategoryParam(event: H3Event): AntiNukeCategory {
	const value = getRouterParam(event, "category") ?? "";
	if (!isAntiNukeCategory(value)) throw antiNukeErrors.UNKNOWN_CATEGORY();
	return value;
}

/** Answers a request whose body or query the validator refused: 400 `{ code: "invalid", errors }`. */
export function throwInvalidAntiNukeBody(
	errors: readonly string[],
	subject: "body" | "query" = "body",
): never {
	throw createH3Error({
		data: { code: "invalid", errors },
		message: `Invalid ${subject}`,
		statusCode: 400,
		statusMessage: `Invalid ${subject}`,
	});
}

/**
 * Reads the query of a request with a schema, or answers 400
 * `{ code: "invalid", errors }` with one `<path>: <message>` per issue.
 */
export function parseAntiNukeQuery<const Schema extends GenericSchema>(
	schema: Schema,
	input: unknown,
): InferOutput<Schema> {
	const result = safeParse(schema, input);
	if (result.success) return result.output;
	return throwInvalidAntiNukeBody(
		result.issues.map((issue) => `${getDotPath(issue) ?? "query"}: ${issue.message}`),
		"query",
	);
}

/** Who a write is made by, for the trust check: the owner of the server and the member who writes. */
export function antiNukeWriter(event: H3Event): { ownerId: string | null; userId: string } {
	const { guild, member } = useManagedGuild(event);
	return { ownerId: guild.owner_id, userId: member.user.id };
}

/**
 * Records a change to the policy of a category in the audit chain. A policy has
 * no settings key of its own, so its fields are filed under
 * `antiNukePolicy.<category>`, as the rules are under `automodRule.<name>`.
 */
export function auditAntiNukePolicyChange(
	event: H3Event,
	category: AntiNukeCategory,
	before: object | null,
	after: object | null,
): void {
	const { guild, member } = useManagedGuild(event);
	const key = `antiNukePolicy.${category}`;

	withAuditMethods(useLogger(event)).audit(
		guildAudit.SETTINGS_UPDATE({
			actor: { type: "user", id: member.user.id, displayName: member.user.username },
			changes: compactSettingsChanges(
				before === null ? {} : { [key]: before },
				after === null ? {} : { [key]: after },
			),
			outcome: "success",
			target: { type: "guild", id: guild.id },
		}),
	);
}

const DENIAL_CODES: ReadonlySet<unknown> = new Set([
	antiNukeErrors.NOT_TRUSTED.code,
	antiNukeErrors.OWNER_ONLY.code,
]);

/**
 * Audits a refusal of a write of the Anti-Nuke, `antinuke.NOT_TRUSTED` or
 * `antinuke.OWNER_ONLY`, as a denied access to the settings, and throws it
 * again. Any other error is thrown as it is.
 */
export function auditAntiNukeDenial(
	event: H3Event,
	error: unknown,
	who: { guildId: string; userId: string; username: string },
): never {
	if (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		DENIAL_CODES.has(error.code)
	) {
		withAuditMethods(useLogger(event)).audit(
			guildAudit.SETTINGS_ACCESS_DENIED({
				actor: { type: "user", id: who.userId, displayName: who.username },
				outcome: "denied",
				reason:
					error.code === antiNukeErrors.OWNER_ONLY.code
						? "Only the owner changes who is immune to the Anti-Nuke"
						: "Only the owner and the immune users change the Anti-Nuke",
				target: { type: "guild", id: who.guildId },
			}),
		);
	}
	throw error;
}

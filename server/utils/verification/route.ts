import type {
	VerificationModeratorRequestBody,
	VerificationRule,
} from "#shared/utils/verification";
import type { H3Event } from "nitro/h3";
import type { GenericSchema, InferOutput } from "valibot";
import { compactSettingsChanges } from "#server/utils/audit/patch-to-changes";
import { authorizeGuildManager, useManagedGuild } from "#server/utils/guilds/manager";
import { VerificationQueueError } from "#server/utils/verification/queue";
import { VerificationRuleError } from "#server/utils/verification/rules";
import { guildAudit } from "#shared/audit/actions";
import { isSnowflake } from "#shared/utils/snowflake";
import { useLogger, withAuditMethods } from "evlog";
import { createError as createH3Error, getRouterParam } from "nuxt/server";
import { getDotPath, safeParse } from "valibot";

/**
 * `authorize` hook of the verification routes: resolves the guild of the path
 * and checks that who asks can manage it. A refusal is audited, as it is for
 * the settings routes.
 */
export const authorizeVerificationManager = authorizeGuildManager(
	"Insufficient permissions to manage the verification",
);

/**
 * A refusal the dashboard can act on. Thrown with h3's `createError` rather
 * than evlog's: its `data` reaches the client in the response body, which is
 * where the page reads the code from.
 */
export function verificationError(
	statusCode: number,
	statusMessage: string,
	data: Record<string, unknown>,
) {
	return createH3Error({ statusCode, statusMessage, message: statusMessage, data });
}

/** Answers a request whose path, query or body was refused, one message per field. */
function throwInvalidVerificationRequest(errors: readonly string[]): never {
	throw verificationError(400, "Invalid request", { code: "invalid", errors: [...errors] });
}

/**
 * Reads a value with a schema, or answers 400 `{ code: "invalid", errors }`
 * with one `<path>: <message>` per issue.
 */
export function parseVerificationInput<const Schema extends GenericSchema>(
	schema: Schema,
	input: unknown,
	label = "body",
): InferOutput<Schema> {
	const result = safeParse(schema, input);
	if (result.success) return result.output;

	return throwInvalidVerificationRequest(
		result.issues.map((issue) => `${getDotPath(issue) ?? label}: ${issue.message}`),
	);
}

/** The guild of the path of a verification route (`:guild`), or 400 when it is no Discord ID. */
export function readVerificationVerifyGuildParam(event: H3Event): string {
	const value = getRouterParam(event, "guild") ?? "";
	if (!isSnowflake(value)) throwInvalidVerificationRequest(["guild: Expected a Discord ID."]);
	return value;
}

/** A row ID of the path (`:rule`, `:stage`, `:request`), or 400 when the text is not one. */
export function readVerificationRowParam(
	event: H3Event,
	name: "rule" | "stage" | "request",
): string {
	const value = getRouterParam(event, name) ?? "";
	if (!/^\d{1,18}$/u.test(value)) throwInvalidVerificationRequest([`${name}: Expected an ID.`]);
	return value;
}

const RULE_ERROR_RESPONSES = {
	invalid: [400, "Invalid rule"],
	limit: [400, "Too many rules"],
	nameTaken: [409, "Rule name taken"],
	unknown: [404, "Rule not found"],
} as const satisfies Record<VerificationRuleError["code"], readonly [number, string]>;

/**
 * Answers a request with what went wrong when a rule was created, edited or
 * deleted: `{ code }`, which for a rule the bot could not run is its problem
 * (a `VerificationRuleProblem`, repeated as `problem`). Anything that is not a
 * {@linkcode VerificationRuleError} is thrown again as it is.
 */
export function throwVerificationRuleError(error: unknown): never {
	if (!(error instanceof VerificationRuleError)) throw error;

	const [status, message] = RULE_ERROR_RESPONSES[error.code];
	// A rule the bot could not run answers its problem as the code, which the
	// editor shows as it shows its own check; `problem` repeats it.
	throw verificationError(status, message, {
		code: error.problem ?? error.code,
		...(error.problem === null ? {} : { problem: error.problem }),
	});
}

const QUEUE_ERROR_RESPONSES = {
	notWaiting: [409, "The member does not wait anymore"],
	unknown: [404, "Not found"],
} as const satisfies Record<VerificationQueueError["code"], readonly [number, string]>;

/**
 * Answers a request with what went wrong when a moderator asked for something
 * from the queue. Anything that is not a {@linkcode VerificationQueueError} is
 * thrown again as it is.
 */
export function throwVerificationQueueError(error: unknown): never {
	if (!(error instanceof VerificationQueueError)) throw error;

	const [status, message] = QUEUE_ERROR_RESPONSES[error.code];
	throw verificationError(status, message, { code: error.code });
}

/** The audit diff addresses a field by a `/`-separated path: a `/` in a name would split it. `∕` reads the same. */
export function auditKey(prefix: string, name: string) {
	return `${prefix}.${name.replaceAll("/", "∕")}`;
}

/** Records a change of the verification of the guild, by keys that are no settings. */
export function auditGuildChange(
	event: H3Event,
	before: Record<string, unknown>,
	after: Record<string, unknown>,
): void {
	const { guild, member } = useManagedGuild(event);
	withAuditMethods(useLogger(event)).audit(
		guildAudit.SETTINGS_UPDATE({
			actor: { type: "user", id: member.user.id, displayName: member.user.username },
			target: { type: "guild", id: guild.id },
			outcome: "success",
			changes: compactSettingsChanges(before, after),
		}),
	);
}

/**
 * Records a change to the rules of a guild in the audit chain. A rule has no
 * settings key of its own, so its fields are filed under `verificationRule.<name>`.
 */
export function auditVerificationRuleChange(
	event: H3Event,
	before: Partial<VerificationRule> | null,
	after: Partial<VerificationRule> | null,
	name: string,
): void {
	const key = auditKey("verificationRule", name);
	auditGuildChange(
		event,
		before === null ? {} : { [key]: before },
		after === null ? {} : { [key]: after },
	);
}

/**
 * Records a moderator's request to the bot in the audit chain. The bot acts,
 * and may still fail, so what is recorded is that it was asked for, under
 * `verificationRequest.<member>`.
 */
export function auditVerificationRequest(
	event: H3Event,
	input: { body: VerificationModeratorRequestBody; userId: string; requestId: string },
): void {
	const { body, userId, requestId } = input;
	const key = auditKey("verificationRequest", userId);
	auditGuildChange(
		event,
		{ [key]: { status: "waiting" } },
		{
			[key]: {
				status: `${body.kind.toLowerCase()} requested`,
				requestId,
				memberRowId: body.memberRowId,
				...(body.kind === "Kick" ? { reason: body.reason?.trim() || null } : {}),
			},
		},
	);
}

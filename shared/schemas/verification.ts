import { isSnowflake } from "#shared/utils/snowflake";
import {
	boolean,
	check,
	literal,
	maxLength,
	nullable,
	number,
	object,
	optional,
	partial,
	picklist,
	pipe,
	regex,
	string,
	trim,
	variant,
} from "valibot";
import {
	VerificationHardActions,
	VerificationRuleLimits,
	VerificationQueueFilters,
	validateVerificationRule,
	type VerificationRuleInput,
} from "../utils/verification";

/** The ID of a row of a table whose key is generated, a positive `bigint`. */
const ROW_ID_PATTERN = /^\d{1,18}$/u;

const SnowflakeSchema = pipe(
	string(),
	check((value) => isSnowflake(value), "Expected a Discord snowflake"),
);

const RowIdSchema = pipe(string(), regex(ROW_ID_PATTERN, "Expected the ID of a row"));

/**
 * A text of a rule. Its length is not checked here but by
 * `validateVerificationRule()`, which names the problem the editor shows; the
 * bound only keeps an absurd body from being read.
 */
const RuleTextSchema = pipe(string(), maxLength(1000), trim());

/**
 * The fields of a rule, each of its type. What makes a rule one the bot can
 * run (a name, a condition, an action, the limits) is `validateVerificationRule()`'s.
 */
const VerificationRuleFieldsEntries = {
	name: RuleTextSchema,
	enabled: boolean(),
	accountAgeMax: nullable(number()),
	defaultAvatar: boolean(),
	generatedName: boolean(),
	nameContains: nullable(RuleTextSchema),
	unverifiedBot: boolean(),
	verify: boolean(),
	roleId: nullable(SnowflakeSchema),
	directMessage: boolean(),
	alertChannelId: nullable(SnowflakeSchema),
	hardAction: nullable(picklist(VerificationHardActions)),
};

/**
 * The body of `POST /api/guilds/:guild/verification/rules`, read field by field:
 * the name is required, everything else takes the bot's default when it is
 * left out (enabled, no condition, no action).
 */
export const VerificationRuleFieldsSchema = object({
	name: VerificationRuleFieldsEntries.name,
	enabled: optional(boolean(), true),
	accountAgeMax: optional(VerificationRuleFieldsEntries.accountAgeMax, null),
	defaultAvatar: optional(boolean(), false),
	generatedName: optional(boolean(), false),
	nameContains: optional(VerificationRuleFieldsEntries.nameContains, null),
	unverifiedBot: optional(boolean(), false),
	verify: optional(boolean(), false),
	roleId: optional(VerificationRuleFieldsEntries.roleId, null),
	directMessage: optional(boolean(), false),
	alertChannelId: optional(VerificationRuleFieldsEntries.alertChannelId, null),
	hardAction: optional(VerificationRuleFieldsEntries.hardAction, null),
});

/**
 * A whole rule the bot can run: {@link VerificationRuleFieldsSchema}, and then
 * `validateVerificationRule()` (its problem is the message of the issue).
 */
export const VerificationRuleInputSchema = pipe(
	VerificationRuleFieldsSchema,
	check(
		(input: VerificationRuleInput) => validateVerificationRule(input) === null,
		(issue) => validateVerificationRule(issue.input as VerificationRuleInput) ?? "invalid",
	),
);

/**
 * The body of `PATCH /api/guilds/:guild/verification/rules/:rule`: the fields
 * that change. The rule they make with the others is checked on the server,
 * against the rule the database has.
 */
export const VerificationRulePatchSchema = partial(object(VerificationRuleFieldsEntries));

/**
 * The query of `GET /api/guilds/:guild/verification/members`: one status, or
 * `all`, and the cursor of the page before: the ID of its last row, after
 * whether that row is of a flagged member for the `Waiting` filter.
 */
export const VerificationQueueQuerySchema = object({
	status: optional(picklist(VerificationQueueFilters), "all"),
	cursor: optional(pipe(string(), regex(/^(?:[01]-)?\d{1,18}$/u, "Expected a cursor"))),
});

/** The body of `POST /api/guilds/:guild/verification/requests`, see `VerificationModeratorRequestBody`. */
export const VerificationModeratorRequestBodySchema = variant("kind", [
	object({ kind: literal("Verify"), memberRowId: RowIdSchema }),
	object({
		kind: literal("Kick"),
		memberRowId: RowIdSchema,
		reason: optional(pipe(string(), trim(), maxLength(VerificationRuleLimits.reason))),
	}),
]);

/** The body of `POST /api/verify/:guild`, see `VerificationVerifyBody`. */
export const VerificationVerifyBodySchema = object({
	memberRowId: RowIdSchema,
	stageId: RowIdSchema,
	// Turnstile's tokens are 2048 characters at most.
	turnstileToken: optional(pipe(string(), trim(), maxLength(2048))),
});

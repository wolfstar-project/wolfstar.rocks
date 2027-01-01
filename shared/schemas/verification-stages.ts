import { isSnowflake } from "#shared/utils/snowflake";
import {
	array,
	boolean,
	check,
	integer,
	maxLength,
	minValue,
	nullable,
	number,
	object,
	optional,
	partial,
	picklist,
	pipe,
	regex,
	string,
	transform,
	type InferOutput,
} from "valibot";
import {
	MaximumVerificationStages,
	VerificationChallenges,
	VerificationFailureActions,
	VerificationStageAudiences,
	VerificationStageTriggers,
} from "../utils/verification-stages";

/** The ID of a row of a table whose key is generated, a positive `bigint`. */
const ROW_ID_PATTERN = /^\d{1,18}$/u;

const SnowflakeSchema = pipe(
	string(),
	check((value) => isSnowflake(value), "Expected a Discord snowflake"),
);

const RowIdSchema = pipe(string(), regex(ROW_ID_PATTERN, "Expected the ID of a row"));

/**
 * The revision a write read: the server refuses the write when the
 * configuration moved on since.
 */
const RevisionSchema = pipe(number(), integer(), minValue(0));

/**
 * A text of a stage. Its length is not checked here but by
 * `parseVerificationStage()`, which names the problem the editor shows; the
 * bound only keeps an absurd body from being read.
 */
const StageTextSchema = pipe(string(), maxLength(1000));

/**
 * The fields of a stage, each of its type. What makes a stage one the bot can
 * run (a name, a question with its answers, the limits) is
 * `parseVerificationStage()`'s.
 */
const VerificationStageFieldsEntries = {
	name: StageTextSchema,
	enabled: boolean(),
	audience: picklist(VerificationStageAudiences),
	trigger: picklist(VerificationStageTriggers),
	challenge: picklist(VerificationChallenges),
	question: nullable(StageTextSchema),
	answers: pipe(array(StageTextSchema), maxLength(50)),
	maxAttempts: number(),
	timeLimit: number(),
	roleId: nullable(SnowflakeSchema),
	failureAction: picklist(VerificationFailureActions),
	failureTimeout: nullable(number()),
};

/**
 * A stage read field by field: the name is required, everything else takes
 * the bot's default when it is left out.
 */
const VerificationStageFieldsSchema = object({
	name: VerificationStageFieldsEntries.name,
	enabled: optional(boolean(), true),
	audience: optional(VerificationStageFieldsEntries.audience, "Everyone"),
	trigger: optional(VerificationStageFieldsEntries.trigger, "Join"),
	challenge: optional(VerificationStageFieldsEntries.challenge, "Button"),
	question: optional(VerificationStageFieldsEntries.question, null),
	answers: optional(VerificationStageFieldsEntries.answers, []),
	maxAttempts: optional(number(), 3),
	timeLimit: optional(number(), 600),
	roleId: optional(VerificationStageFieldsEntries.roleId, null),
	failureAction: optional(VerificationStageFieldsEntries.failureAction, "None"),
	failureTimeout: optional(VerificationStageFieldsEntries.failureTimeout, null),
});

/** The body of `POST /api/guilds/:guild/verification/stages`. */
export const VerificationStageCreateBodySchema = object({
	revision: RevisionSchema,
	stage: VerificationStageFieldsSchema,
});
export type VerificationStageCreateBody = InferOutput<typeof VerificationStageCreateBodySchema>;

/**
 * The body of `PATCH /api/guilds/:guild/verification/stages/:stage`: the fields
 * that change. The stage they make with the others is checked on the server,
 * against the stage the database has.
 */
export const VerificationStagePatchBodySchema = object({
	revision: RevisionSchema,
	stage: partial(object(VerificationStageFieldsEntries)),
});
export type VerificationStagePatchBody = InferOutput<typeof VerificationStagePatchBodySchema>;

/** The body of `PUT /api/guilds/:guild/verification/stages/order`: every stage's ID, in the new order. */
export const VerificationStageOrderBodySchema = object({
	revision: RevisionSchema,
	order: pipe(array(RowIdSchema), maxLength(MaximumVerificationStages)),
});
export type VerificationStageOrderBody = InferOutput<typeof VerificationStageOrderBodySchema>;

/** The body of `PUT /api/guilds/:guild/verification/message`: the channel to post the verification message in. */
export const VerificationMessageBodySchema = object({
	revision: RevisionSchema,
	channelId: SnowflakeSchema,
});
export type VerificationMessageBody = InferOutput<typeof VerificationMessageBodySchema>;

/** The query of `DELETE /api/guilds/:guild/verification/stages/:stage`, which has no body. */
export const VerificationRevisionQuerySchema = object({
	revision: pipe(
		string(),
		regex(/^\d{1,9}$/u, "Expected a revision"),
		transform((value) => Number(value)),
	),
});

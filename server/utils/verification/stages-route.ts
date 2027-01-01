import type {
	VerificationChannelFailure,
	VerificationDiscordFacts,
} from "#server/utils/verification/discord";
import type { VerificationStageRefusal } from "#server/utils/verification/stages";
import type { VerificationChange, VerificationStageStore } from "#server/utils/verification/store";
import type { VerificationStage, VerificationStagesState } from "#shared/utils/verification-stages";
import type { APIGuild } from "discord-api-types/v10";
import type { H3Event } from "nitro/h3";
import { useApi } from "#server/utils/shared";
import { isVerificationCaptchaAvailable } from "#server/utils/verification/captcha";
import {
	fetchVerificationDiscordFacts,
	verificationReadinessInput,
} from "#server/utils/verification/discord";
import { readVerificationMessageState } from "#server/utils/verification/message";
import { auditGuildChange, auditKey, verificationError } from "#server/utils/verification/route";
import { verificationReadiness } from "#shared/utils/verification-stages";

const REFUSAL_RESPONSES = {
	conflict: [409, "The verification changed since it was read"],
	invalid: [400, "Invalid request"],
	limit: [400, "Too many stages"],
	nameTaken: [409, "Stage name taken"],
	role: [422, "WolfStar cannot give this role"],
	stage: [400, "Invalid stage"],
	unknown: [404, "Stage not found"],
} as const satisfies Record<VerificationStageRefusal["code"], readonly [number, string]>;

/**
 * What a change answered when it went through, or the response of its
 * refusal: `{ code }`, with the `problem` of a stage the bot could not run.
 */
export function unwrapVerificationChange<Value>(
	change: VerificationChange<Value, VerificationStageRefusal>,
): Value {
	if (change.ok) return change.value;

	const [status, message] = REFUSAL_RESPONSES[change.error.code];
	throw verificationError(status, message, { ...change.error });
}

/**
 * Answers a channel the verification message cannot go in with 422 and what
 * is wrong: `{ code: "messageChannel" }` for a channel that is no text channel
 * of the server, `{ code: "messagePermissions", missing }` for one WolfStar
 * cannot post in.
 */
export function throwVerificationMessageChannelFailure(failure: VerificationChannelFailure): never {
	throw verificationError(
		422,
		"WolfStar cannot post the verification message in this channel",
		failure.code === "notTextChannel"
			? { code: "messageChannel" }
			: { code: "messagePermissions", missing: failure.missing },
	);
}

/** Answers a role the bot cannot give with 422 `{ code: "role" }`. */
export function throwVerificationRoleFailure(): never {
	throw verificationError(422, "WolfStar cannot give this role", { code: "role" });
}

/**
 * Reads the stages and the message of a guild as every route of them answers:
 * what is stored, the counts of the week, and what Discord says keeps them
 * from working. A route that already asked Discord for the facts hands them
 * over, so they are asked once.
 */
export async function readVerificationStagesState(
	store: VerificationStageStore,
	guild: APIGuild,
	options: { facts?: VerificationDiscordFacts; now?: number } = {},
): Promise<VerificationStagesState> {
	const [record, { week, weekByStage }, facts] = await Promise.all([
		store.read(guild.id),
		store.countWeek(guild.id, options.now ?? Date.now()),
		options.facts ?? fetchVerificationDiscordFacts(guild),
	]);
	const message = await readVerificationMessageState(useApi(), record);
	const captchaAvailable = isVerificationCaptchaAvailable();
	return {
		blockers: verificationReadiness({
			...verificationReadinessInput(record, facts),
			captchaAvailable,
			message,
		}),
		captchaAvailable,
		// A message that was deleted in Discord is posted nowhere.
		messageChannelId: message === "None" ? null : record.messageChannelId,
		revision: record.revision,
		stages: record.stages,
		week,
		weekByStage,
	};
}

/**
 * Records a change to a stage in the audit chain. A stage has no settings key
 * of its own, so its fields are filed under `verificationStage.<name>`.
 */
export function auditVerificationStageChange(
	event: H3Event,
	before: Partial<VerificationStage> | null,
	after: Partial<VerificationStage> | null,
	name: string,
): void {
	const key = auditKey("verificationStage", name);
	auditGuildChange(
		event,
		before === null ? {} : { [key]: before },
		after === null ? {} : { [key]: after },
	);
}

/** Records a change of the order of the stages, by their names, under `verification.order`. */
export function auditVerificationOrderChange(
	event: H3Event,
	before: readonly string[],
	after: readonly string[],
): void {
	auditGuildChange(event, { "verification.order": before }, { "verification.order": after });
}

/** Where the verification message stands: the channel and the message in it. */
interface VerificationMessagePlace {
	channelId: string;
	messageId: string;
}

/**
 * Records the verification message that was posted, or moved, under
 * `verification.message`, as `<channel>/<message>`: a message posted again in the
 * same channel is a change too, and its ID tells it apart.
 */
export function auditVerificationMessageChange(
	event: H3Event,
	before: VerificationMessagePlace | null,
	after: VerificationMessagePlace,
): void {
	const place = (value: VerificationMessagePlace | null) =>
		value === null ? null : `${value.channelId}/${value.messageId}`;
	auditGuildChange(
		event,
		{ "verification.message": place(before) },
		{ "verification.message": place(after) },
	);
}

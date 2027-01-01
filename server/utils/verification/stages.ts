import type {
	VerificationChange,
	VerificationStagesRecord,
	VerificationStageStore,
} from "#server/utils/verification/store";
import type { Snowflake } from "discord-api-types/v10";
import {
	MaximumVerificationStages,
	parseVerificationStage,
	type VerificationStage,
	type VerificationStageInput,
	type VerificationStageProblem,
} from "#shared/utils/verification-stages";

/**
 * Why a change of the verification is refused: another write came first, the
 * guild has the most stages it can have, a name is taken, the stage is gone, the body
 * makes no sense, the role is one the bot cannot give, or the stage is one the
 * bot could not run.
 */
export type VerificationStageRefusal =
	| { code: "conflict" | "limit" | "nameTaken" | "unknown" | "invalid" | "role" }
	| { code: "stage"; problem: VerificationStageProblem };

type StageRefusal = Exclude<VerificationStageRefusal, { code: "conflict" }>;
type StageChange<Value> = Promise<VerificationChange<Value, VerificationStageRefusal>>;

function refuse(error: StageRefusal): { ok: false; error: StageRefusal } {
	return { error, ok: false };
}

function nameTaken(
	record: VerificationStagesRecord,
	name: string,
	ignoreId: string | null,
): boolean {
	const lower = name.toLowerCase();
	return record.stages.some(
		(stage) => stage.id !== ignoreId && stage.name.toLowerCase() === lower,
	);
}

/** Whether a stage other than `ignoreId` is the `Trust` one: a guild has one at most. */
function trustTaken(record: VerificationStagesRecord, ignoreId: string | null): boolean {
	return record.stages.some((stage) => stage.id !== ignoreId && stage.challenge === "Trust");
}

/** The fields of a stored stage an administrator edits. */
function inputOf(stage: VerificationStage): VerificationStageInput {
	const { id: _id, position: _position, createdAt: _createdAt, ...input } = stage;
	return input;
}

/**
 * Creates a stage after the ones the guild has. Refused past six stages, for
 * a name another stage has whatever its case, and for a stage the bot could
 * not run.
 */
export function createVerificationStage(
	store: VerificationStageStore,
	guildId: Snowflake,
	revision: number,
	input: VerificationStageInput,
	rules: { captchaAvailable?: boolean } = {},
): StageChange<VerificationStage> {
	const parsed = parseVerificationStage(input, { captchaAvailable: rules.captchaAvailable });
	if (!parsed.ok) {
		return Promise.resolve(refuse({ code: "stage", problem: parsed.problem }));
	}

	return store.change(guildId, revision, async (writes, current) => {
		if (current.stages.length >= MaximumVerificationStages) return refuse({ code: "limit" });
		if (parsed.value.challenge === "Trust" && trustTaken(current, null)) {
			return refuse({ code: "stage", problem: "trustTaken" });
		}
		if (nameTaken(current, parsed.value.name, null)) return refuse({ code: "nameTaken" });

		const stage = await writes.insertStage(parsed.value, current.stages.length);
		return { ok: true, value: stage };
	});
}

/**
 * Edits a stage. The fields that change are read with the ones the stage has,
 * so a change that leaves the stage one the bot could not run is refused: a
 * `Question` challenge set on a stage with no question, for one.
 *
 * The captcha is given only while the site checks one (`captchaAvailable`); a
 * stage that has it keeps it. Only a role the change sets is checked with
 * `canGiveRole`: the editor sends
 * the whole draft, so a stage whose role WolfStar can no longer give can still
 * be renamed or switched off, and the readiness keeps telling to fix the role.
 *
 * @returns The stage before and after, for the audit trail.
 */
export function updateVerificationStage(
	store: VerificationStageStore,
	guildId: Snowflake,
	revision: number,
	stageId: string,
	patch: Partial<VerificationStageInput>,
	rules: { canGiveRole?: (roleId: Snowflake) => boolean; captchaAvailable?: boolean } = {},
): StageChange<{ before: VerificationStage; after: VerificationStage }> {
	return store.change(guildId, revision, async (writes, current) => {
		const before = current.stages.find((stage) => stage.id === stageId);
		if (!before) return refuse({ code: "unknown" });

		const parsed = parseVerificationStage(
			{ ...inputOf(before), ...patch },
			{
				captchaAvailable: rules.captchaAvailable,
				keepsCaptcha: before.challenge === "Captcha",
				trustTaken: trustTaken(current, stageId),
			},
		);
		if (!parsed.ok) return refuse({ code: "stage", problem: parsed.problem });
		if (nameTaken(current, parsed.value.name, stageId)) return refuse({ code: "nameTaken" });
		const { roleId } = parsed.value;
		const canGiveRole = rules.canGiveRole ?? (() => true);
		if (roleId !== null && roleId !== before.roleId && !canGiveRole(roleId)) {
			return refuse({ code: "role" });
		}

		await writes.updateStage(stageId, parsed.value);
		return { ok: true, value: { after: { ...before, ...parsed.value }, before } };
	});
}

/**
 * Deletes a stage, and closes the gap it leaves in the sequence.
 * @returns The stage that was deleted, for the audit trail.
 */
export function deleteVerificationStage(
	store: VerificationStageStore,
	guildId: Snowflake,
	revision: number,
	stageId: string,
): StageChange<VerificationStage> {
	return store.change(guildId, revision, async (writes, current) => {
		const stage = current.stages.find((entry) => entry.id === stageId);
		if (!stage) return refuse({ code: "unknown" });

		await writes.deleteStage(stageId);
		await writes.setOrder(
			current.stages.filter((entry) => entry.id !== stageId).map((entry) => entry.id),
		);
		return { ok: true, value: stage };
	});
}

/**
 * Puts the stages in a new order. The order names every stage of the guild
 * once: anything else is not an order of these stages.
 *
 * @returns The names of the stages, before and after, for the audit trail.
 */
export function reorderVerificationStages(
	store: VerificationStageStore,
	guildId: Snowflake,
	revision: number,
	order: readonly string[],
): StageChange<{ before: string[]; after: string[] }> {
	return store.change(guildId, revision, async (writes, current) => {
		const ids = current.stages.map((stage) => stage.id);
		const named = new Set(order);
		const isOrderOfThese =
			order.length === ids.length &&
			named.size === ids.length &&
			ids.every((id) => named.has(id));
		if (!isOrderOfThese) return refuse({ code: "invalid" });

		await writes.setOrder(order);
		const nameOf = (id: string) => current.stages.find((stage) => stage.id === id)?.name ?? id;
		return { ok: true, value: { after: order.map(nameOf), before: ids.map(nameOf) } };
	});
}

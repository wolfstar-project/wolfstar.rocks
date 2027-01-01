import type {
	VerificationMessageBody,
	VerificationStageCreateBody,
	VerificationStageOrderBody,
	VerificationStagePatchBody,
} from "#shared/schemas/verification-stages";
import type {
	VerificationStageInput,
	VerificationStagesState,
} from "#shared/utils/verification-stages";
import type { MaybeRefOrGetter } from "vue";
import type { VerificationStageWriteError } from "~/utils/verification-stages";

export type VerificationStageWriteResult =
	| { ok: true; value: VerificationStagesState }
	| { ok: false; error: VerificationStageWriteError };

/**
 * The stages of a guild's verification, its message, this week's counts
 * and what is blocked, and the calls that change it.
 *
 * The stages are rows of their own rather than keys of `GuildData`, so they do
 * not go through the staged-changes bar: each call writes at once. The server
 * answers every read and every write with the whole configuration, and the
 * page shows that answer.
 *
 * Every write sends the revision the page read. When another administrator, or
 * the bot's panel in Discord, changed the verification since, the server refuses
 * the write and `conflict` turns on until {@linkcode reload} reads it again.
 */
export function useVerificationStages(guildId: MaybeRefOrGetter<string | null | undefined>) {
	const id = computed(() => toValue(guildId) ?? null);
	const base = computed(() => `/api/guilds/${id.value}/verification`);

	const asyncData = usePersistedAsyncData(
		() => `guild:${id.value ?? "none"}:verification`,
		async (): Promise<VerificationStagesState | null> => {
			if (!id.value) return null;
			return $fetch<VerificationStagesState>(base.value);
		},
		{
			default: (): VerificationStagesState | null => null,
			watch: [id],
		},
	);

	const state = computed(() => asyncData.data.value ?? null);
	const conflict = ref(false);

	// A conflict belongs to the guild it happened in.
	watch(id, () => {
		conflict.value = false;
	});

	function revision(): number {
		return state.value?.revision ?? 0;
	}

	/**
	 * Runs a write and shows its answer, unless another guild was opened while
	 * the request was in flight: the answer would land in its page.
	 */
	async function write(
		request: () => Promise<VerificationStagesState>,
	): Promise<VerificationStageWriteResult> {
		const requestGuildId = id.value;
		const stillShown = () => id.value === requestGuildId;
		try {
			const value = await request();
			if (stillShown()) void rereadAfterWrite(asyncData, value, stillShown);
			return { ok: true, value };
		} catch (caught) {
			const error = readVerificationStageWriteError(caught);
			if (error.code === "conflict" && stillShown()) conflict.value = true;
			return { error, ok: false };
		}
	}

	// A write sends the revision the administrator saw. The editor passes the
	// one it opened on: the page may read again behind it, and the draft would
	// otherwise be sent with a revision it never saw.
	function createStage(stage: VerificationStageInput, readRevision = revision()) {
		const body: VerificationStageCreateBody = { revision: readRevision, stage };
		return write(() =>
			$fetch<VerificationStagesState>(`${base.value}/stages`, { body, method: "POST" }),
		);
	}

	function updateStage(
		stageId: string,
		stage: Partial<VerificationStageInput>,
		readRevision = revision(),
	) {
		const body: VerificationStagePatchBody = { revision: readRevision, stage };
		return write(() =>
			$fetch<VerificationStagesState>(`${base.value}/stages/${stageId}`, {
				body,
				method: "PATCH",
			}),
		);
	}

	function deleteStage(stageId: string, readRevision = revision()) {
		return write(() =>
			$fetch<VerificationStagesState>(`${base.value}/stages/${stageId}`, {
				method: "DELETE",
				query: { revision: readRevision },
			}),
		);
	}

	/** Puts the stages in a new order: every stage's ID, first to last. */
	function reorderStages(order: string[]) {
		const body: VerificationStageOrderBody = { order, revision: revision() };
		return write(() =>
			$fetch<VerificationStagesState>(`${base.value}/stages/order`, { body, method: "PUT" }),
		);
	}

	/** Posts the verification message in a channel, or moves it there. */
	function publishMessage(channelId: string) {
		const body: VerificationMessageBody = { channelId, revision: revision() };
		return write(() =>
			$fetch<VerificationStagesState>(`${base.value}/message`, { body, method: "PUT" }),
		);
	}

	/** Reads the verification again after a conflict, and ends the conflict when the read went through. */
	async function reload(): Promise<void> {
		await asyncData.refresh();
		if (!asyncData.error.value) conflict.value = false;
	}

	return {
		conflict: readonly(conflict),
		createStage,
		deleteStage,
		error: asyncData.error,
		publishMessage,
		refresh: asyncData.refresh,
		reload,
		reorderStages,
		state,
		status: asyncData.status,
		updateStage,
	};
}

/** What the Verification section hands to its cards. */
export type VerificationStagesModule = ReturnType<typeof useVerificationStages>;

import type { MaybeRefOrGetter } from "vue";

/** Why the website could not even write a request, before the bot saw it. */
export type VerificationRequestRefusal = "notWaiting" | "unknown" | "invalid" | "generic";

/** Where a request of a row stands, while it is sent and once it ended. */
export type VerificationRowRequest = { kind: "Verify" | "Kick" } & (
	| { state: "sending" }
	| VerificationActionResult
);

/** How a request ended, or why it was never written. */
export type VerificationActionResult =
	| VerificationRequestOutcome
	| { state: "refused"; code: VerificationRequestRefusal };

const REFUSAL_CODES = new Set<string>(["notWaiting", "unknown", "invalid"]);

function readRefusal(error: unknown): VerificationRequestRefusal {
	const code = readVerificationRouteCode(error);
	return code !== null && REFUSAL_CODES.has(code)
		? (code as VerificationRequestRefusal)
		: "generic";
}

const EMPTY_COUNTS: Record<VerificationQueueFilter, number> = {
	all: 0,
	Banned: 0,
	Failed: 0,
	Kicked: 0,
	Verified: 0,
	Waiting: 0,
};

interface QueueSnapshot {
	page: VerificationQueuePage;
	scope: string;
}

/**
 * The queue of a guild: the members the verification had wait or stopped in
 * the last seven days, newest first, a page at a time, and the requests a moderator
 * writes for the bot from it.
 *
 * The website never verifies or kicks anyone itself: it writes a request the
 * bot acts on, then asks for it until the bot marks it done or says why it
 * could not, backing off between the looks. Each row keeps where its request
 * stands, so it shows "Sending…" and then the bot's answer.
 */
export function useVerificationQueue(
	{
		guildId,
		filter,
	}: {
		guildId: MaybeRefOrGetter<string | null | undefined>;
		filter: MaybeRefOrGetter<VerificationQueueFilter>;
	},
	polling: VerificationPolling = {},
) {
	const id = computed(() => toValue(guildId) ?? null);
	const currentFilter = computed(() => toValue(filter));
	// An answer says which guild and filter it is of, as the key's change keeps
	// the last answer on `data` until the next one arrives.
	const scope = computed(() => `${id.value ?? "none"}:${currentFilter.value}`);

	const asyncData = usePersistedAsyncData(
		() => `guild:${id.value ?? "none"}:verification:queue:${currentFilter.value}`,
		async (): Promise<QueueSnapshot | undefined> => {
			const requested = scope.value;
			if (!id.value) return undefined;
			const page = await $fetch<VerificationQueuePage>(
				`/api/guilds/${id.value}/verification/members`,
				{ query: { status: currentFilter.value } },
			);
			return { page, scope: requested };
		},
		{ watch: [id, currentFilter] },
	);

	const firstPage = computed<VerificationQueuePage | null>(() => {
		const current = asyncData.data.value;
		return current?.scope === scope.value ? current.page : null;
	});

	// The pages after the first, loaded one by one; a new first page drops them.
	const laterEntries = shallowRef<VerificationQueueEntry[]>([]);
	const laterCursor = ref<string | null | undefined>(undefined);
	const loadingMore = ref(false);
	// A new first page starts the list again: a page asked for before it no
	// longer follows it, so it is dropped when it comes back.
	let generation = 0;
	watch([scope, () => asyncData.data.value], () => {
		generation += 1;
		laterEntries.value = [];
		laterCursor.value = undefined;
	});

	const entries = computed(() => {
		const first = firstPage.value?.entries ?? [];
		const seen = new Set(first.map((entry) => entry.id));
		return [...first, ...laterEntries.value.filter((entry) => !seen.has(entry.id))];
	});
	const nextCursor = computed(() =>
		laterCursor.value === undefined ? (firstPage.value?.nextCursor ?? null) : laterCursor.value,
	);
	const counts = computed(() => firstPage.value?.counts ?? EMPTY_COUNTS);
	const waiting = computed(() => firstPage.value?.waiting ?? 0);

	async function loadMore() {
		const cursor = nextCursor.value;
		const guild = id.value;
		if (!cursor || !guild || loadingMore.value) return;
		const requested = scope.value;
		const started = generation;
		loadingMore.value = true;
		try {
			const page = await $fetch<VerificationQueuePage>(
				`/api/guilds/${guild}/verification/members`,
				{ query: { cursor, status: currentFilter.value } },
			);
			if (scope.value !== requested || generation !== started) return;
			laterEntries.value = [...laterEntries.value, ...page.entries];
			laterCursor.value = page.nextCursor;
		} finally {
			loadingMore.value = false;
		}
	}

	/** Where the request of each row stands, by the row's id. */
	const rowRequests = ref<Record<string, VerificationRowRequest>>({});

	function readRequest(guild: string, requestId: string) {
		return () =>
			$fetch<VerificationRequestState>(
				`/api/guilds/${guild}/verification/requests/${requestId}`,
			);
	}

	/** Writes a request for the bot and waits until it is done, refused, or too long. */
	async function send(body: VerificationModeratorRequestBody): Promise<VerificationActionResult> {
		const guild = id.value;
		if (!guild) return { code: "generic", state: "refused" };
		let requestId: string;
		try {
			({ id: requestId } = await $fetch<{ id: string }>(
				`/api/guilds/${guild}/verification/requests`,
				{ body, method: "POST" },
			));
		} catch (error) {
			return { code: readRefusal(error), state: "refused" };
		}
		return settleVerificationRequest(readRequest(guild, requestId), polling);
	}

	/**
	 * Asks the bot to verify or kick a member who waits, and waits for it. The
	 * list is read again afterwards, whatever the answer: the row may have
	 * moved on, by this request or another.
	 */
	async function act(
		memberRowId: string,
		kind: "Verify" | "Kick",
		reason = "",
	): Promise<VerificationActionResult> {
		if (rowRequests.value[memberRowId]?.state === "sending") {
			return { code: "generic", state: "refused" };
		}
		rowRequests.value = { ...rowRequests.value, [memberRowId]: { kind, state: "sending" } };
		const trimmed = reason.trim();
		const body: VerificationModeratorRequestBody =
			kind === "Verify"
				? { memberRowId, kind }
				: trimmed
					? { memberRowId, kind, reason: trimmed }
					: { memberRowId, kind };
		const result = await send(body);
		rowRequests.value = { ...rowRequests.value, [memberRowId]: { ...result, kind } };
		await asyncData.refresh();
		return result;
	}

	return {
		act,
		counts,
		entries,
		error: asyncData.error,
		hasMore: computed(() => nextCursor.value !== null),
		loadMore,
		loadingMore,
		refresh: asyncData.refresh,
		rowRequests,
		status: asyncData.status,
		waiting,
	};
}

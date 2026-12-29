import type { MaybeRefOrGetter } from "vue";

/**
 * The member reports of a guild, newest first, optionally only those with one
 * status. The list follows the guild and the status as they change.
 */
export function useReports({
	guildId,
	status,
	limit,
	offset,
	q,
	targetId,
	kind,
}: {
	guildId: MaybeRefOrGetter<string | undefined>;
	status?: MaybeRefOrGetter<ReportStatus | undefined>;
	limit?: MaybeRefOrGetter<number>;
	/** How many reports to skip, for the pages after the first. */
	offset?: MaybeRefOrGetter<number>;
	/** Part of the reason or of the reported tag, or the reported member's ID. */
	q?: MaybeRefOrGetter<string | undefined>;
	/** The reported member's ID. */
	targetId?: MaybeRefOrGetter<string | undefined>;
	/** Only the reports of a message, or only those of a member. */
	kind?: MaybeRefOrGetter<ReportKind | undefined>;
}) {
	const resolvedQuery = computed(() => (q === undefined ? undefined : toValue(q)));
	const resolvedStatus = computed(() => (status === undefined ? undefined : toValue(status)));
	const resolvedLimit = computed(() => (limit === undefined ? undefined : toValue(limit)));
	const resolvedOffset = computed(() => (offset === undefined ? 0 : toValue(offset)));
	const resolvedTargetId = computed(() =>
		targetId === undefined ? undefined : toValue(targetId),
	);
	const resolvedKind = computed(() => (kind === undefined ? undefined : toValue(kind)));

	const asyncData = usePersistedAsyncData(
		() =>
			`guild:${toValue(guildId)}:reports:${resolvedStatus.value ?? "all"}:${resolvedLimit.value ?? "default"}:${resolvedOffset.value}:${resolvedQuery.value ?? ""}:${resolvedTargetId.value ?? ""}:${resolvedKind.value ?? ""}`,
		() => {
			const id = toValue(guildId);
			if (!id) return Promise.resolve<ReportListResponse>({ entries: [], total: 0 });
			const query: Record<string, string | number> = {};
			if (resolvedStatus.value) query.status = resolvedStatus.value;
			if (resolvedLimit.value !== undefined) query.limit = resolvedLimit.value;
			if (resolvedOffset.value > 0) query.offset = resolvedOffset.value;
			if (resolvedQuery.value) query.q = resolvedQuery.value;
			if (resolvedTargetId.value) query.targetId = resolvedTargetId.value;
			if (resolvedKind.value) query.kind = resolvedKind.value;
			return $fetch<ReportListResponse>(`/api/guilds/${id}/reports`, { query });
		},
		{
			watch: [
				resolvedStatus,
				resolvedLimit,
				resolvedOffset,
				resolvedQuery,
				resolvedTargetId,
				resolvedKind,
			],
		},
	);

	const entries = computed(() => asyncData.data.value?.entries ?? []);
	const total = computed(() => asyncData.data.value?.total ?? 0);

	/**
	 * Changes the reports held, as a moderator who closed one sees it at once:
	 * the list is cached by the server for a moment, so reading it again could
	 * still show the report open.
	 */
	function patchEntries(patch: (current: Array<ReportEntry>) => Array<ReportEntry>) {
		const current = asyncData.data.value;
		if (!current) return;
		const next = patch(current.entries);
		asyncData.data.value = {
			entries: next,
			total: Math.max(0, current.total - (current.entries.length - next.length)),
		};
	}

	return { ...asyncData, entries, patchEntries, total };
}

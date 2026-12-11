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
}: {
	guildId: MaybeRefOrGetter<string | undefined>;
	status?: MaybeRefOrGetter<ReportStatus | undefined>;
	limit?: MaybeRefOrGetter<number>;
	/** How many reports to skip, for the pages after the first. */
	offset?: MaybeRefOrGetter<number>;
	/** Part of the reason or of the reported tag, or the reported member's ID. */
	q?: MaybeRefOrGetter<string | undefined>;
}) {
	const resolvedQuery = computed(() => (q === undefined ? undefined : toValue(q)));
	const resolvedStatus = computed(() => (status === undefined ? undefined : toValue(status)));
	const resolvedLimit = computed(() => (limit === undefined ? undefined : toValue(limit)));
	const resolvedOffset = computed(() => (offset === undefined ? 0 : toValue(offset)));

	const asyncData = usePersistedAsyncData(
		() =>
			`guild:${toValue(guildId)}:reports:${resolvedStatus.value ?? "all"}:${resolvedLimit.value ?? "default"}:${resolvedOffset.value}:${resolvedQuery.value ?? ""}`,
		() => {
			const id = toValue(guildId);
			if (!id) return Promise.resolve<ReportListResponse>({ entries: [], total: 0 });
			const query: Record<string, string | number> = {};
			if (resolvedStatus.value) query.status = resolvedStatus.value;
			if (resolvedLimit.value !== undefined) query.limit = resolvedLimit.value;
			if (resolvedOffset.value > 0) query.offset = resolvedOffset.value;
			if (resolvedQuery.value) query.q = resolvedQuery.value;
			return $fetch<ReportListResponse>(`/api/guilds/${id}/reports`, { query });
		},
		{ watch: [resolvedStatus, resolvedLimit, resolvedOffset, resolvedQuery] },
	);

	const entries = computed(() => asyncData.data.value?.entries ?? []);
	const total = computed(() => asyncData.data.value?.total ?? 0);

	return { ...asyncData, entries, total };
}

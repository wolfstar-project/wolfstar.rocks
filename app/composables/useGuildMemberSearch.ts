import { MEMBER_SEARCH_LIMIT } from "#shared/schemas/member-search";

/**
 * The members of a guild whose name matches `query`, searched as the admin
 * types. An empty query lists the server's first members, but only while
 * `enabled` (the picker's dialog is open), so a page of pickers asks for nothing
 * until one is used. A slower answer to an older query never replaces a newer
 * one. `settled` is true once `results` answer the current query.
 */
export function useGuildMemberSearch(
	guildId: MaybeRefOrGetter<string | null>,
	query: MaybeRefOrGetter<string>,
	enabled: MaybeRefOrGetter<boolean> = true,
) {
	const debounced = refDebounced(
		computed(() => toValue(query).trim()),
		300,
	);
	const results = ref<FlattenedMember[]>([]);
	const pending = ref(false);
	// Whether the dialog's first answer came in, so opening it does not flash an empty list.
	const loaded = ref(false);
	let latest = 0;

	watch(
		[debounced, () => toValue(guildId), () => toValue(enabled)],
		async ([value, id, on]) => {
			const request = ++latest;
			if (!id || !on) {
				results.value = [];
				pending.value = false;
				loaded.value = false;
				return;
			}
			pending.value = true;
			const found = await $fetch<FlattenedMember[]>(`/api/guilds/${id}/members/search`, {
				query: value.length === 0 ? {} : { query: value },
			}).catch(() => []);
			if (request !== latest) return;
			results.value = found;
			pending.value = false;
			loaded.value = true;
		},
		{ immediate: true },
	);

	// The results answer the query as typed now, not one the debounce still holds back.
	const settled = computed(
		() =>
			!pending.value &&
			debounced.value === toValue(query).trim() &&
			(!toValue(enabled) || loaded.value),
	);

	return { results: computed(() => results.value), pending: readonly(pending), settled };
}

/** The picked members of a guild still in it, by id; the others are left out. */
export async function resolveGuildMembers(
	guildId: string,
	ids: readonly string[],
): Promise<FlattenedMember[]> {
	const found: FlattenedMember[] = [];
	// The route resolves at most MEMBER_SEARCH_LIMIT ids a call.
	for (let start = 0; start < ids.length; start += MEMBER_SEARCH_LIMIT) {
		const chunk = ids.slice(start, start + MEMBER_SEARCH_LIMIT);
		found.push(
			...(await $fetch<FlattenedMember[]>(`/api/guilds/${guildId}/members/search`, {
				query: { ids: chunk.join(",") },
			})),
		);
	}
	return found;
}

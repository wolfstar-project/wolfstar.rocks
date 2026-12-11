import type {
	AntiNukeIncidentPage,
	AntiNukeIncidentView,
	AntiNukeMember,
} from "#shared/utils/anti-nuke";
import type { MaybeRefOrGetter } from "vue";

/**
 * The incidents the Anti-Nuke of the open server recorded, newest first, read
 * a page at a time. They are read only: the bot's buttons in Discord return the
 * roles or dismiss an incident.
 */
export function useAntiNukeIncidents(guildId: MaybeRefOrGetter<string | null | undefined>) {
	const id = computed(() => toValue(guildId) ?? null);

	const asyncData = usePersistedAsyncData(
		() => `guild:${id.value ?? "none"}:antinuke:incidents`,
		async (): Promise<AntiNukeIncidentPage | undefined> => {
			if (!id.value) return undefined;
			return $fetch<AntiNukeIncidentPage>(`/api/guilds/${id.value}/antinuke/incidents`);
		},
		{ watch: [id] },
	);

	const first = computed(() => asyncData.data.value ?? null);

	// The pages after the first, loaded one by one; a new first page drops them.
	const later = shallowRef<AntiNukeIncidentPage[]>([]);
	const loadingMore = ref(false);
	// Whether the last request for an older page failed. The incidents already
	// loaded stay, so this is kept apart from `error`, which is for the first page.
	const loadMoreFailed = ref(false);
	let generation = 0;
	watch([id, () => asyncData.data.value], () => {
		generation += 1;
		later.value = [];
		loadMoreFailed.value = false;
	});

	const incidents = computed<AntiNukeIncidentView[]>(() => {
		const seen = new Set<string>();
		return [first.value, ...later.value].flatMap((page) =>
			(page?.incidents ?? []).filter((incident) => {
				if (seen.has(incident.id)) return false;
				seen.add(incident.id);
				return true;
			}),
		);
	});

	const members = computed<Record<string, AntiNukeMember>>(() =>
		Object.assign({}, first.value?.members, ...later.value.map((page) => page.members)),
	);

	const nextBefore = computed(() => (later.value.at(-1) ?? first.value)?.nextBefore ?? null);

	async function loadMore() {
		const before = nextBefore.value;
		const guild = id.value;
		if (!before || !guild || loadingMore.value) return;
		const started = generation;
		loadingMore.value = true;
		loadMoreFailed.value = false;
		try {
			const page = await $fetch<AntiNukeIncidentPage>(
				`/api/guilds/${guild}/antinuke/incidents`,
				{
					query: { before },
				},
			);
			if (id.value !== guild || generation !== started) return;
			later.value = [...later.value, page];
		} catch {
			// Shown beside the button, which retries from the same page.
			if (id.value === guild && generation === started) loadMoreFailed.value = true;
		} finally {
			loadingMore.value = false;
		}
	}

	return {
		error: asyncData.error,
		hasMore: computed(() => nextBefore.value !== null),
		incidents,
		loadMore,
		loadMoreFailed,
		loadingMore,
		members,
		refresh: asyncData.refresh,
		status: asyncData.status,
	};
}

import type { GuildStatistics, StatisticsWindow } from "#shared/utils/statistics";
import type { MaybeRefOrGetter } from "vue";

/**
 * The statistics of a server over the last `days` days, split on the calendar
 * days of the browser's time zone, so the page labels the days it was given.
 */
export function useGuildStatistics({
	guildId,
	days,
}: {
	guildId: MaybeRefOrGetter<string | undefined>;
	days: MaybeRefOrGetter<StatisticsWindow>;
}) {
	const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
	const resolvedDays = computed(() => toValue(days));

	const asyncData = usePersistedAsyncData(
		() => `guild:${toValue(guildId)}:statistics:${resolvedDays.value}:${timeZone}`,
		() => {
			// Without a guild there is nothing to ask for, and no URL to ask it at.
			const id = toValue(guildId);
			if (!id) {
				return Promise.resolve<GuildStatistics | null>(null);
			}
			return $fetch<GuildStatistics>(`/api/guilds/${id}/statistics`, {
				query: { days: resolvedDays.value, timeZone },
			});
		},
		{ watch: [resolvedDays] },
	);

	return { ...asyncData, statistics: computed(() => asyncData.data.value ?? null) };
}

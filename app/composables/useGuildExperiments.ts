import type { GatedSettingKey, GuildExperimentsResponse } from "#shared/utils/experiments";
import type { MaybeRefOrGetter } from "vue";

/**
 * The settings of a server that sit behind an experiment of Ring, and whether
 * the server is in it. A setting the server is not in is not offered: it is
 * off for the bot whatever it holds, and `settings.patch` refuses to turn it on.
 * While the list is read, or when it cannot be, nothing is offered.
 */
export function useGuildExperiments(guildId: MaybeRefOrGetter<string | null | undefined>) {
	const id = computed(() => toValue(guildId) ?? null);

	const asyncData = usePersistedAsyncData(
		() => `guild:${id.value ?? "none"}:experiments`,
		() =>
			id.value
				? $fetch<GuildExperimentsResponse>(`/api/guilds/${id.value}/experiments`)
				: Promise.resolve(null),
		{
			default: (): GuildExperimentsResponse | null => null,
			watch: [id],
		},
	);

	const settings = computed<readonly GatedSettingKey[]>(
		() => asyncData.data.value?.settings ?? [],
	);

	function isAvailable(setting: GatedSettingKey): boolean {
		return settings.value.includes(setting);
	}

	return { isAvailable, settings };
}

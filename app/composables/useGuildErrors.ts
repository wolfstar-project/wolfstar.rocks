import type { GuildError, GuildErrorLog } from "#shared/utils/guild-errors";
import type { MaybeRefOrGetter } from "vue";

/**
 * The error log of the open server: what the bot failed to do there in the
 * last 7 days, the latest first. The page and the count of the sidebar share
 * it, so removing a fixed failure updates both at once.
 */
export function useGuildErrors(guildId: MaybeRefOrGetter<string | null | undefined>) {
	const id = computed(() => toValue(guildId) ?? null);

	const asyncData = usePersistedAsyncData(
		() => `guild:${id.value ?? "none"}:errors`,
		async (): Promise<GuildErrorLog | undefined> => {
			if (!id.value) {
				return undefined;
			}
			return $fetch<GuildErrorLog>(`/api/guilds/${id.value}/errors`);
		},
		{ watch: [id] },
	);

	const entries = computed<Array<GuildError>>(() => asyncData.data.value?.entries ?? []);
	const removing = ref<ReadonlySet<string>>(new Set());

	/**
	 * Shows the log without what was removed, then reads it again, unless the
	 * admin opened another server meanwhile: a read that started before the
	 * removal would otherwise bring the removed failures back.
	 */
	function keepOnly(guild: string, predicate: (entry: GuildError) => boolean) {
		if (id.value !== guild || !asyncData.data.value) {
			return;
		}
		const written = { entries: asyncData.data.value.entries.filter(predicate) };
		void rereadAfterWrite(asyncData, written, () => id.value === guild);
	}

	/**
	 * Removes one failure once it is fixed. Answers whether it worked; the
	 * entry stays when the bot could not be reached.
	 */
	async function remove(errorId: string): Promise<boolean> {
		const guild = id.value;
		if (!guild) {
			return false;
		}
		removing.value = new Set([...removing.value, errorId]);
		try {
			await $fetch(`/api/guilds/${guild}/errors/${errorId}`, { method: "DELETE" });
			keepOnly(guild, (entry) => entry.id !== errorId);
			return true;
		} catch {
			return false;
		} finally {
			const next = new Set(removing.value);
			next.delete(errorId);
			removing.value = next;
		}
	}

	/** Empties the error log. Answers whether it worked. */
	async function clear(): Promise<boolean> {
		const guild = id.value;
		if (!guild) {
			return false;
		}
		try {
			await $fetch(`/api/guilds/${guild}/errors`, { method: "DELETE" });
			keepOnly(guild, () => false);
			return true;
		} catch {
			return false;
		}
	}

	return {
		clear,
		entries,
		error: asyncData.error,
		refresh: asyncData.refresh,
		remove,
		removing,
		status: asyncData.status,
		/** `null` until the log is read, so the sidebar shows no count rather than a wrong one. */
		total: computed(() => (asyncData.data.value ? asyncData.data.value.entries.length : null)),
	};
}

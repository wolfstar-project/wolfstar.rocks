import type { MaybeRefOrGetter } from "vue";

/**
 * One case, named by its ID, with everything its dialog shows (`GET /api/guilds/:guild/cases/:case`):
 * the note only the moderators read, the proof, why it was closed and its history.
 * Nothing is fetched while there is no case to ask for, and a case is read
 * again every time it is opened, since a moderator may have edited it since.
 */
export function useModerationCase({
	guildId,
	caseId,
}: {
	guildId: MaybeRefOrGetter<string | undefined>;
	caseId: MaybeRefOrGetter<string | null>;
}) {
	const asyncData = useAsyncData(
		() => `guild:${toValue(guildId)}:case:${toValue(caseId) ?? "none"}`,
		async () => {
			const guild = toValue(guildId);
			const id = toValue(caseId);
			if (!guild || id === null) return null;
			return $fetch<ModerationCaseDetail>(`/api/guilds/${guild}/cases/${id}`);
		},
		{
			default: () => null,
			server: false,
			watch: [() => toValue(guildId), () => toValue(caseId)],
		},
	);

	return { ...asyncData, detail: asyncData.data };
}

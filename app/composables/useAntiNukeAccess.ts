import { resolveAntiNukeAccess, type AntiNukeAccess } from "#shared/utils/anti-nuke";

/**
 * What the signed-in user may do with the Anti-Nuke of the open server: the
 * owner and the immune users change it, the owner alone changes who is immune.
 * It reads the saved lists, never the staged ones: a draft of the lists does
 * not make anybody immune.
 *
 * The server decides again on every write, under a lock, on the lists the
 * database holds then, so this only decides what the page offers. Until the
 * server and the account are in, nothing is offered and `ready` is false, so
 * the page does not tell a trusted user that they cannot edit.
 */
export function useAntiNukeAccess() {
	const { guildData } = useGuildData();
	const { originalGuildSettings } = useGuildSettings();
	const { discordUser } = useDiscordAccount();

	const ready = computed(
		() => !!discordUser.value?.id && !!guildData.value && !!originalGuildSettings.value,
	);

	const access = computed<AntiNukeAccess>(() =>
		resolveAntiNukeAccess(
			{ antiNukeImmuneUsers: originalGuildSettings.value?.antiNukeImmuneUsers ?? [] },
			guildData.value?.ownerId ?? null,
			discordUser.value?.id,
		),
	);

	return { access, ready };
}

/**
 * Section and guild switches that respect unsaved edits. Staged guild settings
 * survive section switches, but Anti-Nuke policy drafts live in the cards and
 * require confirmation before leaving the section.
 *
 * Kept apart from `useActiveGuild()` on purpose: `useGuildSettingsChanges()`
 * depends on the active guild, so folding this in would make the two
 * composable modules import each other.
 */
export function useDashboardNavigation() {
	const { activeGuildId, pendingNavigation, section, selectGuild, setSection } = useActiveGuild();
	const { guildSettingsChanges } = useGuildSettingsChanges();
	const { hasUnsavedPolicyDrafts } = useAntiNukePolicyDrafts();

	const hasStagedChanges = computed(
		() =>
			guildSettingsChanges.value !== undefined &&
			Object.keys(guildSettingsChanges.value).length > 0,
	);

	function goToSection(slug: string) {
		if (slug === section.value) {
			return;
		}
		if (hasUnsavedPolicyDrafts.value) {
			pendingNavigation.value = { section: slug };
			return;
		}
		setSection(slug);
	}

	function goToGuild(guildId: string | null) {
		if (guildId === activeGuildId.value) {
			return;
		}
		if (hasStagedChanges.value || hasUnsavedPolicyDrafts.value) {
			pendingNavigation.value = { guildId };
			return;
		}
		selectGuild(guildId);
	}

	function confirmPendingNavigation() {
		const pending = pendingNavigation.value;
		pendingNavigation.value = null;
		if (!pending) {
			return;
		}
		if (pending.guildId !== undefined) {
			selectGuild(pending.guildId);
		}
		if (pending.section !== undefined) {
			setSection(pending.section);
		}
	}

	function cancelPendingNavigation() {
		pendingNavigation.value = null;
	}

	return {
		activeGuildId,
		cancelPendingNavigation,
		confirmPendingNavigation,
		goToGuild,
		goToSection,
		hasStagedChanges,
		pendingNavigation,
		section,
	};
}

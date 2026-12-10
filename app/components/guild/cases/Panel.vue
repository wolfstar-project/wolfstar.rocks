<template>
	<DashboardPageHeader
		:title="ts('guild_cases.page_title')"
		:description="ts('guild_cases.page_subtitle')"
	/>

	<!-- Punishments given by hand only become cases when one of the four switches is on. -->
	<UAlert
		v-if="tracksNothing"
		class="mb-4"
		color="info"
		variant="subtle"
		icon="ic:round-info-outline"
		:title="ts('guild_cases.untracked.title')"
		:description="ts('guild_cases.untracked.description')"
		:actions="[
			{
				label: ts('guild_cases.untracked.action'),
				color: 'neutral',
				variant: 'outline',
				onClick: () => goToSection('moderation'),
			},
		]"
	/>

	<GuildCasesTable />
</template>

<script setup lang="ts">
const { ts } = useI18n();
const { goToSection } = useDashboardNavigation();
const { guildSettings } = useGuildSettings();

// Said only once the settings are read: without them nothing is known yet.
const tracksNothing = computed(() => {
	const settings = guildSettings.value;
	return (
		settings !== undefined &&
		!settings.moderationTrackBans &&
		!settings.moderationTrackTimeouts &&
		!settings.moderationTrackKicks &&
		!settings.moderationTrackRoles
	);
});
</script>

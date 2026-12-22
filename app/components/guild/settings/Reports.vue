<template>
	<DashboardPageHeader
		:title="ts('guild_settings.reports.title')"
		:description="ts('guild_settings.reports.subtitle')"
	/>

	<GuildSettingsForm
		:schema="schema"
		:state="state"
		:map-to-guild-data="mapToGuildData"
		:aria-label="ts('guild_settings.reports.module_form_aria')"
		@error="onError"
	>
		<GuildModuleBanner
			icon="ic:round-flag"
			:title="ts('dashboard.nav.reports')"
			:hint="ts('guild_settings.reports.module_description')"
			:on="state.modulesReports === true"
		>
			<ManaSwitch
				v-model="state.modulesReports"
				:aria-label="
					ts('guild_settings.modules.toggle_aria', {
						title: ts('dashboard.nav.reports'),
					})
				"
			/>
		</GuildModuleBanner>
	</GuildSettingsForm>

	<ManaTabs v-model="tab" :items="tabs" :aria-label="ts('guild_settings.reports.tabs.aria')">
		<template #panel="{ item }">
			<GuildReportsSettings v-if="item.id === 'settings'" />
			<GuildReportsQueue v-else />
		</template>
	</ManaTabs>
</template>

<script setup lang="ts">
type ReportsTab = "settings" | "queue";

/**
 * The Reports section: the module's switch, then two tabs. Settings holds where
 * the reports go and who may file them (staged with the save bar), Reports the
 * queue moderators act on. The switch stays above the tabs, since it is the
 * whole module's.
 */
const { ts } = useI18n();

const { mapToGuildData, onError, schema, state } = useSettingsForm({
	toggles: ["modulesReports"],
});

// A staged change lives in the draft of the save bar, not in the tab, so the
// tab that is not on screen is unmounted without losing it.
const tab = useState<ReportsTab>("app:reports-tab", () => "settings");
const tabs = computed(() => [
	{ id: "settings", label: ts("guild_settings.reports.tabs.settings") },
	{ id: "queue", label: ts("guild_settings.reports.tabs.queue") },
]);
</script>

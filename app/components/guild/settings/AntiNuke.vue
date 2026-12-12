<template>
	<DashboardPageHeader
		:title="ts('guild_settings.antinuke.title')"
		:description="ts('guild_settings.antinuke.subtitle')"
	>
		<DashboardNavBadge slug="antinuke" />
	</DashboardPageHeader>

	<GuildAntinukeAccessNotice />

	<GuildSettingsForm
		:schema="schema"
		:state="state"
		:map-to-guild-data="mapToGuildData"
		:aria-label="ts('guild_settings.antinuke.form_aria')"
		@error="onError"
	>
		<GuildModuleBanner
			icon="ic:round-gpp-maybe"
			:title="ts('guild_settings.antinuke.title')"
			:hint="
				state.antiNukeEnabled
					? ts('guild_settings.antinuke.on_summary')
					: ts('guild_settings.antinuke.off_summary')
			"
			:on="state.antiNukeEnabled"
		>
			<ManaSwitch
				v-model="state.antiNukeEnabled"
				:disabled="!access.canEdit"
				:aria-label="ts('guild_settings.antinuke.switch_aria')"
			/>
		</GuildModuleBanner>
	</GuildSettingsForm>

	<GuildAntinukeAlerts />
	<GuildAntinukeImmune />
	<GuildAntinukePolicies />
	<GuildAntinukeIncidents />
</template>

<script setup lang="ts">
/**
 * The Anti-Nuke section: the module's switch, where it reports, who is immune
 * (staged with the save bar), the policy of each category (written at once)
 * and the incidents it recorded. Only the owner and the immune users edit it.
 */
const { ts } = useI18n();
const { access } = useAntiNukeAccess();

const { mapToGuildData, onError, schema, state } = useSettingsForm({
	toggles: ["antiNukeEnabled"],
});
</script>

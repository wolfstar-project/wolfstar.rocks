<template>
	<GuildSettingsForm
		:schema="schema"
		:state="state"
		:map-to-guild-data="mapToGuildData"
		:aria-label="ts('guild_settings.antinuke.alerts.form_aria')"
		@error="onError"
	>
		<section class="console-card" :aria-labelledby="headingId">
			<div class="an-heading">
				<h2 :id="headingId">{{ ts("guild_settings.antinuke.alerts.title") }}</h2>
				<span class="an-heading-rule" aria-hidden="true"></span>
			</div>

			<div class="mt-4 grid gap-4 @xl:grid-cols-2">
				<SelectChannel
					v-model="state.antiNukeLogChannel"
					layout="field"
					:guild="guildData"
					:disabled="!access.canEdit"
					:label="ts('guild_settings.antinuke.alerts.log')"
					:tooltip-title="ts('guild_settings.antinuke.alerts.log_help')"
					:empty-label="ts('guild_settings.antinuke.alerts.not_logged')"
				/>
				<SelectRole
					v-model="state.antiNukeAlertRole"
					layout="field"
					:guild="guildData"
					:disabled="!access.canEdit"
					:label="ts('guild_settings.antinuke.alerts.role')"
					:tooltip-title="ts('guild_settings.antinuke.alerts.role_help')"
					:empty-label="ts('guild_settings.antinuke.alerts.no_role')"
				/>
			</div>

			<div class="mt-4 border-t border-(--home-border-subtle) pt-1">
				<GuildSettingsToggleRow
					v-model="state.antiNukeNotifyOwner"
					name="antiNukeNotifyOwner"
					:disabled="!access.canEdit"
					:title="ts('guild_settings.antinuke.alerts.notify_owner')"
					:description="ts('guild_settings.antinuke.alerts.notify_owner_help')"
				/>
				<GuildSettingsToggleRow
					v-model="state.antiNukeWatchBots"
					name="antiNukeWatchBots"
					:disabled="!access.canEdit"
					:title="ts('guild_settings.antinuke.alerts.watch_bots')"
					:description="ts('guild_settings.antinuke.alerts.watch_bots_help')"
				/>
			</div>
		</section>
	</GuildSettingsForm>
</template>

<script setup lang="ts">
/**
 * Where the Anti-Nuke reports, who it pings, and whether it acts on apps.
 * Staged with the save bar; read only for a user the server would refuse.
 */
const { ts } = useI18n();
const { guildData } = useGuildData();
const { access } = useAntiNukeAccess();

const headingId = useId();

const { mapToGuildData, onError, schema, state } = useSettingsForm({
	one: ["antiNukeLogChannel", "antiNukeAlertRole"],
	toggles: ["antiNukeNotifyOwner", "antiNukeWatchBots"],
});
</script>

<style scoped>
@reference "@/assets/css/main.css";

.an-heading {
	@apply flex items-center gap-3;
}

.an-heading h2 {
	@apply text-[1.0625rem] font-semibold whitespace-nowrap;
}

.an-heading-rule {
	@apply h-px flex-1;
	background-color: var(--console-border);
}
</style>

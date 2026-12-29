<template>
	<GuildSettingsForm
		:schema="schema"
		:state="state"
		:map-to-guild-data="mapToGuildData"
		:aria-label="ts('guild_settings.reports.form_aria')"
		@error="onError"
	>
		<section class="console-card" :aria-labelledby="headingId">
			<div class="reports-card-heading">
				<h2 :id="headingId">{{ ts("guild_settings.reports.settings_title") }}</h2>
				<span aria-hidden="true"></span>
			</div>

			<div class="reports-fields">
				<SelectChannel
					v-for="config in ConfigurableReportChannels"
					:key="config.key"
					v-model="state[config.key]"
					layout="field"
					:guild="guildData"
					:label="translateEntry(config, 'name')"
					:tooltip-title="translateEntry(config, 'description')"
				/>
				<SelectRole
					v-for="config in ConfigurableReportRoles"
					:key="config.key"
					v-model="state[config.key]"
					layout="field"
					:guild="guildData"
					:label="translateEntry(config, 'name')"
					:tooltip-title="translateEntry(config, 'description')"
				/>
			</div>

			<div class="mt-3">
				<GuildSettingsToggleRow
					v-for="config in ConfigurableReportToggles"
					:key="config.key"
					v-model="state[config.key]"
					:name="config.key"
					:title="translateEntry(config, 'name')"
					:description="translateEntry(config, 'description')"
				/>
			</div>

			<div class="mt-4">
				<GuildMemberPicker
					v-if="guildData"
					:ids="state.reportsBlockedUsers"
					:guild-id="guildData.id"
					:label="ts('guild_settings.reports.blocked_title')"
					@update:ids="state.reportsBlockedUsers = $event"
				/>
				<p class="mt-1.5 text-[0.8125rem] text-muted">
					{{ ts("guild_settings.reports.blocked_help") }}
				</p>
				<p v-if="tooManyBlockedReporters" class="mt-2 text-sm text-error" role="alert">
					{{
						ts("guild_settings.reports.blocked_too_many", {
							maximum: MAXIMUM_BLOCKED_REPORTERS,
						})
					}}
				</p>
			</div>
		</section>
	</GuildSettingsForm>
</template>

<script setup lang="ts">
/**
 * Where the reports go and who may file them: the channel and the role the bot
 * posts them with, its switches, and the members who cannot file one. Staged
 * with the save bar, as the module's switch above the tabs is.
 */
const { ts } = useI18n();
const { translateEntry } = useSettingsEntryI18n();
const { guildData } = useGuildData();

const headingId = useId();

const MAXIMUM_BLOCKED_REPORTERS = SETTING_LIST_LIMITS.reportsBlockedUsers;

// The picker takes any number, the save does not: said here, next to the
// list, before the save is refused.
const tooManyBlockedReporters = computed(
	() => state.reportsBlockedUsers.length > MAXIMUM_BLOCKED_REPORTERS,
);

const { mapToGuildData, onError, schema, state } = useSettingsForm({
	one: [
		...ConfigurableReportChannels.map((entry) => entry.key),
		...ConfigurableReportRoles.map((entry) => entry.key),
	],
	toggles: ConfigurableReportToggles.map((entry) => entry.key),
	many: ["reportsBlockedUsers"],
});
</script>

<style scoped>
@reference "@/assets/css/main.css";

.reports-card-heading {
	@apply flex items-center gap-3;
}

.reports-card-heading h2 {
	@apply text-[1.0625rem] font-semibold whitespace-nowrap;
}

.reports-card-heading span {
	@apply h-px flex-1;
	background-color: var(--console-border);
}

/* Two fields share a row from `md` up, as in the design; one keeps its half. */
.reports-fields {
	@apply mt-4 grid gap-5 @xl:grid-cols-2;
}
</style>

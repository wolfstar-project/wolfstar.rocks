<template>
	<GuildSettingsForm
		:schema="schema"
		:state="state"
		:map-to-guild-data="mapToGuildData"
		:aria-label="ts('guild_settings.verification.flagged.form_aria')"
		@error="onError"
	>
		<section class="console-card" :aria-labelledby="headingId">
			<div class="jg-heading">
				<h2 :id="headingId">{{ ts("guild_settings.verification.flagged.title") }}</h2>
				<span class="jg-heading-rule" aria-hidden="true"></span>
			</div>
			<p class="mt-1.5 text-[0.8125rem] leading-normal text-muted">
				{{ ts("guild_settings.verification.flagged.help") }}
			</p>

			<div class="mt-4 grid gap-4 @xl:grid-cols-2">
				<SelectRole
					v-model="state.verificationPendingRole"
					layout="field"
					:guild="guildData"
					:label="ts('guild_settings.verification.flagged.pending_role')"
					:tooltip-title="ts('guild_settings.verification.flagged.pending_role_help')"
					:empty-label="ts('guild_settings.verification.flagged.no_pending_role')"
				/>
				<SelectRole
					v-model="state.verificationVerifiedRole"
					layout="field"
					:guild="guildData"
					:label="ts('guild_settings.verification.flagged.verified_role')"
					:tooltip-title="ts('guild_settings.verification.flagged.verified_role_help')"
					:empty-label="ts('guild_settings.verification.flagged.no_verified_role')"
				/>
			</div>
		</section>
	</GuildSettingsForm>
</template>

<script setup lang="ts">
/**
 * The two roles of the members a rule flags: the one they hold while they
 * wait, and the one that replaces it once they are in; staged with the save bar.
 */
const { ts } = useI18n();
const { guildData } = useGuildData();

const headingId = useId();

const { mapToGuildData, onError, schema, state } = useSettingsForm({
	one: ["verificationPendingRole", "verificationVerifiedRole"],
});
</script>

<style scoped>
@reference "@/assets/css/main.css";

.jg-heading {
	@apply flex items-center gap-3;
}

.jg-heading h2 {
	@apply text-[1.0625rem] font-semibold whitespace-nowrap;
}

.jg-heading-rule {
	@apply h-px flex-1;
	background-color: var(--console-border);
}
</style>

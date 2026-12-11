<template>
	<GuildSettingsForm
		:schema="schema"
		:state="state"
		:map-to-guild-data="mapToGuildData"
		:aria-label="ts('guild_settings.antinuke.immune.form_aria')"
		@error="onError"
	>
		<section class="console-card" :aria-labelledby="headingId">
			<div class="an-heading">
				<h2 :id="headingId">{{ ts("guild_settings.antinuke.immune.title") }}</h2>
				<span class="an-heading-rule" aria-hidden="true"></span>
			</div>
			<p class="mt-1.5 text-[0.8125rem] leading-normal text-muted">
				{{ ts("guild_settings.antinuke.immune.help") }}
			</p>
			<p class="mt-1.5 text-[0.8125rem] leading-normal text-muted">
				{{ ts("guild_settings.antinuke.immune.trusted_help") }}
			</p>
			<p
				v-if="state.antiNukeImmuneUsers.length + state.antiNukeImmuneRoles.length === 0"
				class="mt-3 text-[0.8125rem] text-muted"
			>
				{{ ts("guild_settings.antinuke.immune.nobody") }}
			</p>

			<div class="mt-4 grid gap-5 @xl:grid-cols-2">
				<GuildMemberPicker
					v-if="guildData"
					:ids="state.antiNukeImmuneUsers"
					:guild-id="guildData.id"
					:disabled="!access.canEditImmune"
					:label="ts('guild_settings.antinuke.immune.members')"
					@update:ids="state.antiNukeImmuneUsers = $event"
				/>
				<SelectRoles
					v-model="state.antiNukeImmuneRoles"
					layout="chips"
					:guild="guildData"
					:disabled="!access.canEditImmune"
					:label="ts('guild_settings.antinuke.immune.roles')"
					:empty-label="ts('select.none')"
				/>
			</div>
		</section>
	</GuildSettingsForm>
</template>

<script setup lang="ts">
/**
 * The members and roles the Anti-Nuke never acts on. Only the owner changes
 * them, so for everyone else the pickers show the lists without editing.
 */
const { ts } = useI18n();
const { guildData } = useGuildData();
const { access } = useAntiNukeAccess();

const headingId = useId();

const { mapToGuildData, onError, schema, state } = useSettingsForm({
	many: ["antiNukeImmuneUsers", "antiNukeImmuneRoles"],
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

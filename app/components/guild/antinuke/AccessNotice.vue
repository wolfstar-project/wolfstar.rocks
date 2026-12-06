<template>
	<aside
		v-if="ready && message"
		class="console-card flex items-start gap-3"
		:aria-label="ts('guild_settings.antinuke.access.aria')"
	>
		<UIcon name="lucide:lock" class="mt-0.5 size-5 shrink-0 text-muted" aria-hidden="true" />
		<div class="min-w-0">
			<p class="text-sm font-bold">{{ ts("guild_settings.antinuke.access.title") }}</p>
			<p class="mt-0.5 text-[0.8125rem] leading-normal text-muted">{{ message }}</p>
		</div>
	</aside>
</template>

<script setup lang="ts">
/**
 * Says why the controls of the Anti-Nuke are read only for this user. The
 * server refuses their writes either way; this tells them before they try.
 */
const { ts } = useI18n();
const { access, ready } = useAntiNukeAccess();

const message = computed(() => {
	if (!access.value.canEdit) return ts("guild_settings.antinuke.access.not_trusted");
	if (!access.value.canEditImmune) return ts("guild_settings.antinuke.access.immune_owner_only");
	return null;
});
</script>

<template>
	<section :aria-labelledby="headingId" class="flex flex-col gap-4">
		<div>
			<div class="an-heading">
				<h2 :id="headingId">{{ ts("guild_settings.antinuke.policies.title") }}</h2>
				<span class="an-heading-rule" aria-hidden="true"></span>
			</div>
			<p class="mt-1.5 text-[0.8125rem] leading-normal text-muted">
				{{ ts("guild_settings.antinuke.policies.help") }}
			</p>
		</div>

		<div v-if="isLoading" class="grid gap-4 @4xl:grid-cols-2">
			<USkeleton v-for="n in 4" :key="n" class="h-56 w-full rounded-lg" />
		</div>

		<div v-else-if="hasFailed" class="flex flex-col items-start gap-2" role="alert">
			<p class="text-[0.8125rem] text-toned">
				{{ ts("guild_settings.antinuke.policies.load_failed") }}
			</p>
			<ManaButton variant="secondary" size="sm" @click="refresh()">
				{{ ts("guild_settings.antinuke.retry") }}
			</ManaButton>
		</div>

		<div v-else class="grid gap-4 @4xl:grid-cols-2">
			<GuildAntinukePolicyCard
				v-for="policy in policies"
				:key="policy.category"
				:policy="policy"
				:can-edit="access.canEdit"
				:actions="{
					restore: () => restore(policy.category),
					save: (data) => save(policy.category, data),
				}"
			/>
		</div>
	</section>
</template>

<script setup lang="ts">
/** One card per category of the open server's Anti-Nuke, each saved on its own. */
const { ts } = useI18n();
const { activeGuildId } = useActiveGuild();
const { access } = useAntiNukeAccess();
const { error, policies, refresh, restore, save, status } = useAntiNukePolicies(activeGuildId);

const headingId = useId();

const isLoading = computed(
	() => (status.value === "idle" || status.value === "pending") && policies.value.length === 0,
);
const hasFailed = computed(() => !!error.value && policies.value.length === 0);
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

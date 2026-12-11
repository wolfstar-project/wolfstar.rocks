<template>
	<form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
		<p class="text-sm text-default">
			{{ ts("guild_cases.delete.description", { id: caseNumber }) }}
		</p>
		<p class="text-sm text-muted">{{ ts("guild_cases.delete.hint") }}</p>

		<GuildCasesActionError v-if="failure" :code="failure.code" :errors="failure.errors" />

		<div class="flex flex-wrap justify-end gap-2">
			<ManaButton variant="secondary" :disabled="pending" @click="emit('cancel')">
				{{ ts("guild_cases.actions.cancel") }}
			</ManaButton>
			<ManaButton type="submit" variant="critical-primary" :loading="pending">
				{{ ts("guild_cases.delete.confirm") }}
			</ManaButton>
		</div>
	</form>
</template>

<script setup lang="ts">
const { caseId, caseNumber } = defineProps<{ caseId: string; caseNumber: number }>();

const emit = defineEmits<{
	cancel: [];
	deleted: [];
}>();

const { ts } = useI18n();
const { guildData } = useGuildData();
const { remove, pending } = useModerationCaseActions({
	caseId: () => caseId,
	guildId: () => guildData.value?.id,
});

const failure = ref<{ code: CaseActionErrorCode; errors: string[] } | null>(null);

async function submit() {
	if (pending.value) return;
	failure.value = null;
	const result = await remove();
	// A case that is already gone is as deleted: the list drops it all the same.
	if (result.ok || result.code === "notFound") emit("deleted");
	else failure.value = { code: result.code, errors: result.errors };
}
</script>

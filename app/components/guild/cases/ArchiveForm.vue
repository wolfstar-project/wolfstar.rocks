<template>
	<form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
		<p class="text-sm text-default">{{ ts("guild_cases.archive.description") }}</p>

		<ManaTextArea
			v-model="reason"
			:label="ts('guild_cases.archive.reason')"
			:helper-text="ts('guild_cases.archive.reason_hint')"
			:maxlength="MAXIMUM_CASE_REASON_LENGTH"
			:rows="3"
			autosize
			:max-rows="8"
		/>

		<ManaCheckbox
			v-model="notify"
			:label="ts('guild_cases.archive.notify')"
			:description="ts('guild_cases.archive.notify_hint')"
		/>

		<GuildCasesActionError v-if="failure" :code="failure.code" :errors="failure.errors" />

		<div class="flex flex-wrap justify-end gap-2">
			<ManaButton variant="secondary" :disabled="pending" @click="emit('cancel')">
				{{ ts("guild_cases.actions.cancel") }}
			</ManaButton>
			<ManaButton type="submit" :loading="pending">
				{{ ts("guild_cases.archive.confirm") }}
			</ManaButton>
		</div>
	</form>
</template>

<script setup lang="ts">
import type { ModerationCaseWriteOutcome } from "#shared/types/moderation-log";
import { MAXIMUM_CASE_REASON_LENGTH } from "#shared/utils/case-edit";

const { caseId } = defineProps<{ caseId: number }>();

const emit = defineEmits<{
	cancel: [];
	saved: [outcome: ModerationCaseWriteOutcome];
}>();

const { ts } = useI18n();
const { guildData } = useGuildData();
const { archive, pending } = useModerationCaseActions({
	caseId: () => caseId,
	guildId: () => guildData.value?.id,
});

const reason = ref("");
const notify = ref(false);
const failure = ref<{ code: CaseActionErrorCode; errors: string[] } | null>(null);

async function submit() {
	if (pending.value) return;
	failure.value = null;
	const result = await archive({ notify: notify.value, reason: reason.value.trim() || null });
	if (result.ok) emit("saved", result.value);
	else failure.value = { code: result.code, errors: result.errors };
}
</script>

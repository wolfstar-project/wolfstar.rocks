<template>
	<form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
		<ManaTextArea
			v-model="reason"
			:label="ts('guild_cases.edit.reason')"
			:helper-text="ts('guild_cases.edit.reason_hint')"
			:maxlength="MAXIMUM_CASE_REASON_LENGTH"
			:rows="3"
			autosize
			:max-rows="8"
		/>

		<ManaTextInput
			v-if="takesDuration"
			v-model="duration"
			:label="ts('guild_cases.edit.duration')"
			:helper-text="durationHint"
			:placeholder="ts('guild_cases.edit.duration_placeholder')"
			:maxlength="MAXIMUM_CASE_DURATION_LENGTH"
			autocomplete="off"
		/>

		<ManaTextArea
			v-model="staffNote"
			:label="ts('guild_cases.dialog.staff_note')"
			:helper-text="ts('guild_cases.dialog.staff_note_hint')"
			:maxlength="MAXIMUM_CASE_STAFF_NOTE_LENGTH"
			:rows="3"
			autosize
			:max-rows="8"
		/>

		<ManaCheckbox
			v-model="notify"
			:label="ts('guild_cases.edit.notify')"
			:description="ts('guild_cases.edit.notify_hint')"
		/>

		<GuildCasesActionError v-if="failure" :code="failure.code" :errors="failure.errors" />

		<div class="flex flex-wrap justify-end gap-2">
			<ManaButton variant="secondary" :disabled="pending" @click="emit('cancel')">
				{{ ts("guild_cases.actions.cancel") }}
			</ManaButton>
			<ManaButton type="submit" :loading="pending" :disabled="!body">
				{{ ts("guild_cases.edit.save") }}
			</ManaButton>
		</div>
	</form>
</template>

<script setup lang="ts">
import type {
	ModerationCaseDetail,
	ModerationLogEntry,
	ModerationCaseWriteOutcome,
} from "#shared/types/moderation-log";
import type { CaseEditData } from "#shared/utils/case-edit";
import {
	MAXIMUM_CASE_DURATION_LENGTH,
	MAXIMUM_CASE_REASON_LENGTH,
	MAXIMUM_CASE_STAFF_NOTE_LENGTH,
} from "#shared/utils/case-edit";

const { entry, detail } = defineProps<{
	entry: ModerationLogEntry;
	/** Holds the note the form starts from. */
	detail: ModerationCaseDetail | null;
}>();

const emit = defineEmits<{
	cancel: [];
	saved: [outcome: ModerationCaseWriteOutcome];
}>();

const { ts } = useI18n();
const { guildData } = useGuildData();
const { edit, pending } = useModerationCaseActions({
	caseId: () => entry.caseId,
	guildId: () => guildData.value?.id,
});

const reason = ref(entry.reason ?? "");
const duration = ref("");
const staffNote = ref(detail?.staffNote ?? "");
const notify = ref(false);
const failure = ref<{ code: CaseActionErrorCode; errors: string[] } | null>(null);

// Only a case still in course, of a type that keeps a duration, takes a new one;
// the bot checks it again, so this only spares the others a field that always fails.
const takesDuration = computed(
	() => entry.status === "open" && moderationCaseDuration(entry).kind !== "none",
);

const durationHint = computed(() => {
	const current = moderationCaseDuration(entry);
	const now =
		current.kind === "timed"
			? current.label
			: current.kind === "permanent"
				? ts("guild_logs.permanent")
				: "–";
	return ts("guild_cases.edit.duration_hint", { current: now });
});

function sameText(next: string, before: string | null | undefined): boolean {
	return next.trim() === (before ?? "").trim();
}

/** Only what changed is sent: a key that is left out stays as it is. */
const body = computed<CaseEditData | null>(() => {
	const data: CaseEditData = { notify: notify.value };
	let changed = false;
	if (!sameText(reason.value, entry.reason)) {
		data.reason = reason.value.trim() || null;
		changed = true;
	}
	if (takesDuration.value && duration.value.trim()) {
		data.duration = duration.value.trim();
		changed = true;
	}
	if (!sameText(staffNote.value, detail?.staffNote)) {
		data.staffNote = staffNote.value.trim() || null;
		changed = true;
	}
	return changed ? data : null;
});

async function submit() {
	const data = body.value;
	if (!data || pending.value) return;
	failure.value = null;
	const result = await edit(data);
	if (result.ok) emit("saved", result.value);
	else failure.value = { code: result.code, errors: result.errors };
}
</script>

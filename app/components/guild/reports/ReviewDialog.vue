<template>
	<ManaModal
		v-model:open="open"
		size="md"
		full-screen-on-mobile
		:title="title"
		:subtitle="subtitle"
		@after-leave="onAfterLeave"
	>
		<form
			v-if="report"
			:id="formId"
			class="flex flex-col gap-4"
			novalidate
			@submit.prevent="submit"
		>
			<template v-if="mode === 'action'">
				<ManaRadioGroup
					v-model="action"
					variant="card"
					orientation="horizontal"
					:legend="ts('guild_settings.reports.queue.review.action_legend')"
					:items="actionItems"
					items-class="review-actions"
				/>

				<ManaTextInput
					v-if="takesDuration"
					v-model="duration"
					:label="ts('guild_settings.reports.queue.review.duration')"
					:helper-text="ts('guild_settings.reports.queue.review.duration_hint')"
					:placeholder="ts('guild_settings.reports.queue.review.duration_placeholder')"
					:maxlength="MAXIMUM_REPORT_DURATION_LENGTH"
					autocomplete="off"
				/>

				<ManaTextArea
					v-model="reason"
					:label="ts('guild_settings.reports.queue.review.reason')"
					:helper-text="ts('guild_settings.reports.queue.review.reason_hint')"
					:maxlength="MAXIMUM_REPORT_REASON_LENGTH"
					:rows="3"
					autosize
					:max-rows="8"
				/>

				<ManaTextArea
					v-model="staffNote"
					:label="ts('guild_settings.reports.queue.review.staff_note')"
					:helper-text="ts('guild_settings.reports.queue.review.staff_note_hint')"
					:maxlength="MAXIMUM_CASE_STAFF_NOTE_LENGTH"
					:rows="2"
					autosize
					:max-rows="6"
				/>

				<ManaCheckbox
					v-model="notify"
					:label="ts('guild_settings.reports.queue.review.notify')"
					:description="ts('guild_settings.reports.queue.review.notify_hint')"
				/>
			</template>

			<ManaCheckbox
				v-if="hasMessage"
				v-model="deleteMessage"
				:label="ts('guild_settings.reports.queue.review.delete_message')"
			/>

			<ManaCheckbox
				v-if="mode === 'dismiss'"
				v-model="blockReporter"
				:label="ts('guild_settings.reports.queue.review.block_reporter')"
				:description="ts('guild_settings.reports.queue.review.block_reporter_hint')"
			/>

			<div v-if="failure" class="review-error" role="alert">
				<p class="font-semibold">{{ ts(REVIEW_ERROR_KEYS[failure.code]) }}</p>
				<ul v-if="failure.errors.length > 0" class="mt-1 list-disc pl-5">
					<li v-for="line in failure.errors" :key="line">{{ line }}</li>
				</ul>
			</div>
		</form>

		<template #footer>
			<div class="flex w-full flex-wrap justify-end gap-2">
				<ManaButton variant="secondary" :disabled="pending" @click="open = false">
					{{ ts("guild_settings.reports.queue.review.cancel") }}
				</ManaButton>
				<ManaButton
					type="submit"
					:form="formId"
					:loading="pending"
					:variant="mode === 'action' ? 'critical-primary' : 'primary'"
				>
					{{
						mode === "action"
							? ts("guild_settings.reports.queue.review.confirm_action")
							: ts("guild_settings.reports.queue.review.confirm_dismiss")
					}}
				</ManaButton>
			</div>
		</template>
	</ManaModal>
</template>

<script setup lang="ts">
import type { ReportEntry, ReportReviewOutcome } from "#shared/types/report";
import type { ReportAction } from "#shared/utils/report-review";
import type { ReportReviewErrorCode, ReportReviewFailure } from "~/composables/useReportReview";
import { MAXIMUM_CASE_STAFF_NOTE_LENGTH } from "#shared/utils/case-edit";
import {
	MAXIMUM_REPORT_DURATION_LENGTH,
	MAXIMUM_REPORT_REASON_LENGTH,
	REPORT_ACTIONS,
	REPORT_ACTIONS_WITH_DURATION,
} from "#shared/utils/report-review";

/**
 * Takes an action on an open report, or dismisses it, as the buttons of the
 * report do in Discord. The report closes there too.
 */
const open = defineModel<boolean>("open", { default: false });

const { report, mode } = defineProps<{
	/** The report the dialog is about; it stays set while the dialog closes. */
	report: ReportEntry | null;
	mode: "action" | "dismiss";
}>();

const emit = defineEmits<{
	/** The report is closed: the queue shows its new state. */
	closed: [report: ReportEntry, outcome: ReportReviewOutcome, action: ReportAction | null];
}>();

const { ts } = useI18n();
const { guildData } = useGuildData();
const { act, dismiss, pending } = useReportReview({ guildId: () => guildData.value?.id });

const REVIEW_ERROR_KEYS = {
	closed: "guild_settings.reports.queue.review.errors.closed",
	forbidden: "guild_settings.reports.queue.review.errors.forbidden",
	generic: "guild_settings.reports.queue.review.errors.generic",
	invalid: "guild_settings.reports.queue.review.errors.invalid",
	notFound: "guild_settings.reports.queue.review.errors.not_found",
	refused: "guild_settings.reports.queue.review.errors.refused",
	unavailable: "guild_settings.reports.queue.review.errors.unavailable",
} as const satisfies Record<ReportReviewErrorCode, string>;

// Literal keys, one per action, so the i18n report sees each.
const ACTION_LABEL_KEYS = {
	ban: "guild_settings.reports.queue.review.actions.ban",
	kick: "guild_settings.reports.queue.review.actions.kick",
	mute: "guild_settings.reports.queue.review.actions.mute",
	note: "guild_settings.reports.queue.review.actions.note",
	softban: "guild_settings.reports.queue.review.actions.softban",
	timeout: "guild_settings.reports.queue.review.actions.timeout",
	warn: "guild_settings.reports.queue.review.actions.warn",
} as const satisfies Record<ReportAction, string>;

const formId = useId();
const action = ref<ReportAction>("warn");
const duration = ref("");
const reason = ref("");
const staffNote = ref("");
const notify = ref(true);
const deleteMessage = ref(false);
const blockReporter = ref(false);
const failure = ref<ReportReviewFailure | null>(null);

const actionItems = computed(() =>
	REPORT_ACTIONS.map((value) => ({ label: ts(ACTION_LABEL_KEYS[value]), value })),
);
const takesDuration = computed(() => REPORT_ACTIONS_WITH_DURATION.has(action.value));
const hasMessage = computed(() => report?.messageId != null);
const member = computed(() => (report ? reportTargetName(report.targetTag) : ""));

const title = computed(() => {
	if (!report) {
		return "";
	}
	return mode === "action"
		? ts("guild_settings.reports.queue.review.take_action_title", { id: report.id })
		: ts("guild_settings.reports.queue.review.dismiss_title", { id: report.id });
});
const subtitle = computed(() =>
	mode === "action"
		? ts("guild_settings.reports.queue.review.take_action_description", {
				member: member.value,
			})
		: ts("guild_settings.reports.queue.review.dismiss_description", { member: member.value }),
);

// Each report opens on its own reason and a clean form.
watch(
	[open, () => report?.id, () => mode],
	([isOpen]) => {
		if (!isOpen || !report) {
			return;
		}
		action.value = "warn";
		duration.value = "";
		reason.value = report.reason;
		staffNote.value = "";
		notify.value = true;
		deleteMessage.value = false;
		blockReporter.value = false;
		failure.value = null;
	},
	{ immediate: true },
);

async function submit() {
	if (pending.value || !report) {
		return;
	}
	failure.value = null;
	const result =
		mode === "action"
			? await act(report.id, {
					action: action.value,
					deleteMessage: hasMessage.value && deleteMessage.value,
					duration: takesDuration.value ? duration.value.trim() : "",
					notify: notify.value,
					reason: reason.value.trim(),
					staffNote: staffNote.value.trim() || null,
				})
			: await dismiss(report.id, {
					blockReporter: blockReporter.value,
					deleteMessage: hasMessage.value && deleteMessage.value,
				});
	if (!result.ok) {
		failure.value = { code: result.code, errors: result.errors };
		return;
	}
	emit("closed", report, result.value, mode === "action" ? action.value : null);
	open.value = false;
}

function onAfterLeave() {
	failure.value = null;
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.review-error {
	@apply rounded-[6px] border border-error/40 bg-error/10 px-3 py-2 text-sm text-error;
}

:deep(.review-actions) {
	@apply grid gap-2;
	grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
}
</style>

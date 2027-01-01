<template>
	<section class="console-card" :aria-labelledby="headingId">
		<div class="ob-heading">
			<h3 :id="headingId">{{ ts("guild_settings.verification_stages.stages.title") }}</h3>
			<span class="ob-heading-rule" aria-hidden="true"></span>
			<span class="ob-count">
				{{
					ts("guild_settings.verification_stages.stages.count", {
						count: stages.length,
						max: MaximumVerificationStages,
					})
				}}
			</span>
			<ManaButton
				variant="primary"
				v-if="stages.length < MaximumVerificationStages"
				size="sm"
				:disabled="locked"
				@click="openEditor(null)"
			>
				{{ ts("guild_settings.verification_stages.stages.new") }}
			</ManaButton>
		</div>
		<p class="mt-1.5 text-[0.8125rem] leading-normal text-muted">
			{{ ts("guild_settings.verification_stages.stages.help") }}
		</p>

		<div v-if="stages.length === 0" class="ob-empty mt-4">
			<span class="ob-empty-icon" aria-hidden="true">
				<UIcon name="ic:round-checklist" class="size-6 text-muted" />
			</span>
			<p class="text-base font-bold">
				{{ ts("guild_settings.verification_stages.stages.empty_title") }}
			</p>
			<p class="max-w-95 text-[0.8125rem] leading-[1.55] text-muted">
				{{ ts("guild_settings.verification_stages.stages.empty_description") }}
			</p>
			<ManaButton variant="primary" size="sm" :disabled="locked" @click="openEditor(null)">
				{{ ts("guild_settings.verification_stages.stages.new") }}
			</ManaButton>
		</div>

		<ol v-else class="mt-4 flex flex-col">
			<li v-for="(stage, index) in stages" :key="stage.id" class="ob-item">
				<GuildVerificationStageRow
					:stage="stage"
					:number="index + 1"
					:status="statusOf(stage)"
					:counts="state.weekByStage[stage.id] ?? NO_COUNTS"
					:first="index === 0"
					:last="index === stages.length - 1"
					:disabled="locked || busy"
					@toggle="toggleStage(stage, $event)"
					@edit="openEditor(stage)"
					@move="moveStage(stage, index, $event)"
				/>
			</li>
		</ol>

		<GuildVerificationStageEditor
			v-model:open="editorOpen"
			:stage="editedStage"
			:guild="guildData"
			:saving="saving"
			:locked="locked"
			:error-message="editorError"
			:captcha-available="state.captchaAvailable"
			:trust-taken="trustTaken"
			@save="saveStage"
			@delete="askDeleteFromEditor"
		/>

		<ManaModal
			:open="stageToDelete !== null"
			:title="ts('guild_settings.verification_stages.stages.delete_title')"
			:subtitle="
				ts('guild_settings.verification_stages.stages.delete_description', {
					name: stageToDelete?.name ?? '',
				})
			"
			:dismissable="!saving"
			@update:open="!$event && (stageToDelete = null)"
		>
			<template #footer>
				<div class="flex w-full justify-end gap-2">
					<ManaButton
						variant="secondary"
						:disabled="saving"
						@click="stageToDelete = null"
					>
						{{ ts("guild_settings.verification_stages.stages.cancel") }}
					</ManaButton>
					<ManaButton variant="critical-primary" :loading="saving" @click="confirmDelete">
						{{ ts("guild_settings.verification_stages.stages.delete_confirm") }}
					</ManaButton>
				</div>
			</template>
		</ManaModal>
	</section>
</template>

<script setup lang="ts">
import type {
	VerificationStageCounts,
	VerificationStage,
	VerificationStageInput,
	VerificationStagesState,
} from "#shared/utils/verification-stages";
import type {
	VerificationStagesModule,
	VerificationStageWriteResult,
} from "~/composables/useVerificationStages";
import type { VerificationStageWriteError } from "~/utils/verification-stages";
import {
	blockedVerificationStageIds,
	MaximumVerificationStages,
} from "#shared/utils/verification-stages";
/**
 * The stages of the open server, in the order a member meets them, each with
 * whether the bot can run it and how many members passed it this week. A
 * stage is a row of its own, written at once like an auto-moderation rule,
 * not staged with the settings.
 */
const { state, stagesModule } = defineProps<{
	state: VerificationStagesState;
	/** The calls that change the verification, and whether the page must reload first. */
	stagesModule: Pick<
		VerificationStagesModule,
		"conflict" | "createStage" | "deleteStage" | "reorderStages" | "updateStage"
	>;
}>();

const { ts } = useI18n();
const text = useVerificationStageText();
const names = useVerificationNames();
const toast = useToast();
const { guildData } = useGuildData();

const headingId = useId();

const NO_COUNTS: VerificationStageCounts = { failed: 0, passed: 0, waiting: 0 };

const stages = computed(() => state.stages);
const blocked = computed(() => blockedVerificationStageIds(state.blockers, state.stages));
// After a conflict every write would be refused until the page reloads.
const locked = computed(() => stagesModule.conflict.value);

function statusOf(stage: VerificationStage): "ready" | "blocked" | "off" {
	if (!stage.enabled) return "off";
	return blocked.value.has(stage.id) ? "blocked" : "ready";
}

const editorOpen = ref(false);
const editedStage = ref<VerificationStage | null>(null);
const trustTaken = computed(() =>
	state.stages.some((stage) => stage.challenge === "Trust" && stage.id !== editedStage.value?.id),
);
// The revision the editor opened on: its save, and a delete it asks for, are
// sent with it, so a draft never overwrites a change it did not show.
const editedRevision = ref(0);
// A stage is deleted from its editor only, so the confirm takes its revision.
const deleteRevision = ref(0);
const editorError = ref<string | null>(null);
const stageToDelete = ref<VerificationStage | null>(null);
const saving = ref(false);
const busy = ref(false);

// Reloading after a conflict replaces the stages under the editor: what it
// shows may no longer be the stage, so it closes.
watch(locked, (isLocked, wasLocked) => {
	if (wasLocked && !isLocked) {
		editorOpen.value = false;
		stageToDelete.value = null;
	}
});

function openEditor(stage: VerificationStage | null) {
	editedStage.value = stage;
	editedRevision.value = state.revision;
	editorError.value = null;
	editorOpen.value = true;
}

function messageOf(error: VerificationStageWriteError): string {
	return verificationStageWriteErrorMessage(error, {}, text, names);
}

/** A conflict is said by the section's banner, which offers to reload: a toast would say it twice. */
function notifyFailure(error: VerificationStageWriteError) {
	if (error.code === "conflict") return;
	toast.add({
		color: "error",
		description: messageOf(error),
		icon: "heroicons:x-circle",
		title: ts("guild_settings.save_failed"),
	});
}

function notifySuccess(titleKey: string, name: string) {
	toast.add({
		color: "success",
		description: ts("guild_settings.verification_stages.stages.toasts.applies"),
		icon: "heroicons:check-circle",
		title: ts(titleKey, { name }),
	});
}

async function saveStage(body: VerificationStageInput) {
	saving.value = true;
	editorError.value = null;
	const target = editedStage.value;
	const result = target
		? await stagesModule.updateStage(target.id, body, editedRevision.value)
		: await stagesModule.createStage(body, editedRevision.value);
	saving.value = false;

	if (!result.ok) {
		editorError.value = messageOf(result.error);
		notifyFailure(result.error);
		return;
	}

	editorOpen.value = false;
	notifySuccess(
		target
			? "guild_settings.verification_stages.stages.toasts.saved"
			: "guild_settings.verification_stages.stages.toasts.created",
		body.name,
	);
}

/** Runs a write of a row, with the rows' buttons off until it is back. */
async function runRowWrite(write: () => Promise<VerificationStageWriteResult>) {
	busy.value = true;
	const result = await write();
	busy.value = false;
	if (!result.ok) notifyFailure(result.error);
	return result;
}

function toggleStage(stage: VerificationStage, enabled: boolean) {
	return runRowWrite(() => stagesModule.updateStage(stage.id, { enabled }));
}

async function moveStage(stage: VerificationStage, index: number, direction: -1 | 1) {
	const order = moveVerificationStage(
		stages.value.map((entry) => entry.id),
		index,
		direction,
	);
	if (order === null) return;

	const result = await runRowWrite(() => stagesModule.reorderStages(order));
	if (result.ok)
		notifySuccess("guild_settings.verification_stages.stages.toasts.moved", stage.name);
}

function askDeleteFromEditor() {
	const stage = editedStage.value;
	editorOpen.value = false;
	deleteRevision.value = editedRevision.value;
	stageToDelete.value = stage;
}

async function confirmDelete() {
	const stage = stageToDelete.value;
	if (!stage) return;

	saving.value = true;
	const result = await stagesModule.deleteStage(stage.id, deleteRevision.value);
	saving.value = false;
	stageToDelete.value = null;

	if (result.ok) {
		notifySuccess("guild_settings.verification_stages.stages.toasts.deleted", stage.name);
	} else {
		notifyFailure(result.error);
	}
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.ob-heading {
	@apply flex flex-wrap items-center gap-3;
}

.ob-heading h3 {
	@apply text-[1.0625rem] font-semibold whitespace-nowrap;
}

.ob-heading-rule {
	@apply h-px min-w-6 flex-1;
	background-color: var(--console-border);
}

/* The design system's soft badge: a blurple tint. */
.ob-count {
	@apply inline-flex h-6.5 items-center rounded-full bg-primary/15 px-2.5 text-xs font-semibold text-primary tabular-nums theme-light:text-default;
}

.ob-item + .ob-item {
	border-top: 1px solid var(--home-border-subtle);
}

.ob-empty {
	@apply flex flex-col items-center gap-2.5 rounded-[10px] px-6 py-8 text-center;
	border: 1px dashed var(--console-border);
}

.ob-empty-icon {
	@apply flex size-13 items-center justify-center rounded-full;
	background-color: var(--console-active);
}
</style>

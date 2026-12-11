<template>
	<ManaModal
		v-model:open="open"
		size="lg"
		full-screen-on-mobile
		:title="entry ? ts('guild_logs.case.title', { id: entry.caseNumber }) : ''"
		:subtitle="subtitle"
		@close-auto-focus="emit('closeAutoFocus', $event)"
		@after-leave="onAfterLeave"
	>
		<div v-if="entry" class="flex flex-col gap-5">
			<div v-if="notice" class="case-notice" role="status">
				<p class="font-semibold">{{ ts(notice.key) }}</p>
				<template v-if="notice.warnings.length > 0">
					<p class="mt-1">{{ ts("guild_cases.actions.warnings") }}</p>
					<ul class="list-disc pl-5">
						<li v-for="warning in notice.warnings" :key="warning">{{ warning }}</li>
					</ul>
				</template>
			</div>

			<GuildCasesEditForm
				v-if="view === 'edit'"
				:entry="entry"
				:detail="detail"
				@cancel="view = 'details'"
				@saved="(outcome) => onChanged('guild_cases.edit.done', outcome)"
			/>
			<GuildCasesArchiveForm
				v-else-if="view === 'archive'"
				:case-id="entry.id"
				@cancel="view = 'details'"
				@saved="(outcome) => onChanged('guild_cases.archive.done', outcome)"
			/>
			<GuildCasesDeleteConfirm
				v-else-if="view === 'delete'"
				:case-id="entry.id"
				:case-number="entry.caseNumber"
				@cancel="view = 'details'"
				@deleted="onDeleted"
			/>
			<GuildCasesDetail
				v-else
				:entry="entry"
				:detail="detail"
				:status="status"
				:view="view"
				@filter-member="(id, name) => emit('filterMember', id, name)"
				@filter-moderator="(id, name) => emit('filterModerator', id, name)"
			/>
		</div>

		<template v-if="entry && (view === 'details' || view === 'history')" #footer>
			<div class="case-footer">
				<ManaButton
					variant="secondary"
					:icon="view === 'history' ? 'ic:round-arrow-back' : 'ic:round-history'"
					@click="view = view === 'history' ? 'details' : 'history'"
				>
					{{
						view === "history"
							? ts("guild_cases.dialog.back")
							: ts("guild_cases.dialog.history")
					}}
				</ManaButton>
				<template v-if="detail?.canEdit">
					<ManaButton
						variant="critical-secondary"
						icon="ic:round-delete-outline"
						@click="openView('delete')"
					>
						{{ ts("guild_cases.delete.action") }}
					</ManaButton>
					<ManaButton
						v-if="entry.status !== 'archived'"
						variant="secondary"
						icon="ic:round-inventory-2"
						@click="openView('archive')"
					>
						{{ ts("guild_cases.archive.action") }}
					</ManaButton>
					<ManaButton icon="ic:round-edit" @click="openView('edit')">
						{{ ts("guild_cases.edit.action") }}
					</ManaButton>
				</template>
			</div>
		</template>
	</ManaModal>
</template>

<script setup lang="ts">
import type {
	ModerationCaseDetail,
	ModerationCaseWriteOutcome,
	ModerationLogEntry,
} from "#shared/types/moderation-log";

const open = defineModel<boolean>("open", { default: false });

const { entry } = defineProps<{
	/** The case the dialog is about; it stays set while the dialog closes, so it does not empty out during the transition. */
	entry: ModerationLogEntry | null;
}>();

const emit = defineEmits<{
	closeAutoFocus: [event: Event];
	filterMember: [userId: string, name: string];
	filterModerator: [moderatorId: string, name: string];
	/** The case was edited or archived: the list shows its new state. */
	changed: [entry: ModerationLogEntry];
	/** The case was deleted: the list drops it. */
	removed: [caseId: string];
}>();

const { ts } = useI18n();
const { guildData } = useGuildData();

type View = "details" | "history" | "edit" | "archive" | "delete";
const view = ref<View>("details");
// What the last change said, shown on the details until the next one is opened.
const notice = ref<{ key: string; warnings: string[] } | null>(null);

const SUBTITLE_KEY = {
	archive: "guild_cases.archive.title",
	delete: "guild_cases.delete.title",
	details: "guild_cases.dialog.description",
	edit: "guild_cases.edit.title",
	history: "guild_cases.dialog.description",
} as const satisfies Record<View, string>;
const subtitle = computed(() => ts(SUBTITLE_KEY[view.value]));

const guildId = computed(() => guildData.value?.id);
// The case stays read until the dialog has left the screen, so what it shows
// does not empty out during the fade.
const caseId = ref<string | null>(null);
watch(
	[open, () => entry?.id],
	([isOpen, id]) => {
		if (isOpen && id != null) caseId.value = id;
	},
	{ immediate: true },
);
const { detail, status, refresh } = useModerationCase({ guildId, caseId });

// A case opens on its details, whatever the last one was left on.
watch(
	() => entry?.id,
	() => {
		view.value = "details";
		notice.value = null;
	},
);

function openView(next: View) {
	notice.value = null;
	view.value = next;
}

/** The case as the list has it: without what only the dialog reads. */
function toEntry(read: ModerationCaseDetail): ModerationLogEntry {
	const {
		canEdit: _canEdit,
		closeReason: _closeReason,
		closedAt: _closedAt,
		edits: _edits,
		proof: _proof,
		staffNote: _staffNote,
		...rest
	} = read;
	return rest;
}

async function onChanged(key: string, outcome: ModerationCaseWriteOutcome) {
	notice.value = { key, warnings: outcome.warnings };
	view.value = "details";
	// The case is read again, so the dialog and the list show what the bot saved.
	await refresh();
	// If the read failed, what is held is the case before the change: the list keeps its row.
	if (status.value !== "error" && detail.value) emit("changed", toEntry(detail.value));
}

function onDeleted() {
	if (!entry) return;
	emit("removed", entry.id);
	open.value = false;
}

function onAfterLeave() {
	view.value = "details";
	notice.value = null;
	caseId.value = null;
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.case-footer {
	@apply flex w-full flex-wrap items-center justify-end gap-2;
}

/* History stays at the start; the changes to the case sit at the end. */
.case-footer > :first-child {
	@apply sm:mr-auto;
}

/* On a phone the four buttons make two even rows instead of a ragged line. */
.case-footer > * {
	@apply max-sm:grow max-sm:basis-[calc(50%-0.25rem)];
}

.case-notice {
	@apply rounded-[6px] border border-default bg-elevated px-3 py-2 text-sm text-default;
}
</style>

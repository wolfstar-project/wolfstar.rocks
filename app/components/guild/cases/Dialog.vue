<template>
	<ManaModal
		v-model:open="open"
		size="lg"
		full-screen-on-mobile
		:title="entry ? ts('guild_logs.case.title', { id: entry.caseId }) : ''"
		:subtitle="ts('guild_cases.dialog.description')"
		@close-auto-focus="emit('closeAutoFocus', $event)"
		@after-leave="onAfterLeave"
	>
		<GuildCasesDetail
			v-if="entry"
			:entry="entry"
			:detail="detail"
			:status="status"
			:view="view"
			@filter-member="(id, name) => emit('filterMember', id, name)"
			@filter-moderator="(id, name) => emit('filterModerator', id, name)"
		/>

		<template #footer>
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
		</template>
	</ManaModal>
</template>

<script setup lang="ts">
import type { ModerationLogEntry } from "#shared/types/moderation-log";

const open = defineModel<boolean>("open", { default: false });

const { entry } = defineProps<{
	/** The case the dialog is about; it stays set while the dialog closes, so it does not empty out during the transition. */
	entry: ModerationLogEntry | null;
}>();

const emit = defineEmits<{
	closeAutoFocus: [event: Event];
	filterMember: [userId: string, name: string];
	filterModerator: [moderatorId: string, name: string];
}>();

const { ts } = useI18n();
const { guildData } = useGuildData();

const view = ref<"details" | "history">("details");

const guildId = computed(() => guildData.value?.id);
// The case stays read until the dialog has left the screen, so what it shows
// does not empty out during the fade.
const caseId = ref<number | null>(null);
watch(
	[open, () => entry?.caseId],
	([isOpen, id]) => {
		if (isOpen && id != null) caseId.value = id;
	},
	{ immediate: true },
);
const { detail, status } = useModerationCase({ guildId, caseId });

// A case opens on its details, whatever the last one was left on.
watch(
	() => entry?.caseId,
	() => {
		view.value = "details";
	},
);

function onAfterLeave() {
	view.value = "details";
	caseId.value = null;
}
</script>

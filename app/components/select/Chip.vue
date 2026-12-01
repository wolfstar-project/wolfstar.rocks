<template>
	<span class="select-chip" :class="{ 'select-chip--channel': kind === 'channel' }" :title="note">
		<SelectOptionMark v-if="kind === 'role'" kind="role" :color />
		<SelectOptionMark v-else-if="kind === 'member'" kind="member" :avatar compact />
		<span class="truncate">{{ kind === "channel" ? `#${label}` : label }}</span>
		<span v-if="note" class="sr-only">{{ note }}</span>
		<button
			type="button"
			class="select-chip-remove"
			:disabled
			:aria-label="ts('select.remove_option', { name: label })"
			@click="emit('remove')"
		>
			<UIcon name="ic:round-close" class="size-3.5" aria-hidden="true" />
		</button>
	</span>
</template>

<script setup lang="ts">
import type { SelectKind } from "./Base.vue";

/** A chosen channel, role or member, with a button that removes it. */
const {
	label,
	kind,
	color,
	avatar,
	note,
	disabled = false,
} = defineProps<{
	label: string;
	kind: SelectKind;
	/** CSS colour of a role's icon. */
	color?: string;
	/** Picture of a member. */
	avatar?: string;
	/** What to know of it, such as a member no longer in the server. */
	note?: string;
	disabled?: boolean;
}>();

const emit = defineEmits<{ remove: [] }>();

const { ts } = useI18n();
</script>

<style scoped>
@reference "@/assets/css/main.css";

.select-chip {
	@apply inline-flex h-7 max-w-full min-w-0 items-center gap-1.5 rounded-full bg-base-content/8 py-0 pr-1.5 pl-2.5 text-[0.8125rem] font-semibold;
}

.select-chip--channel {
	@apply bg-primary/15 text-primary theme-light:text-default;
}

.select-chip-remove {
	@apply flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 opacity-70;
	color: inherit;
}

.select-chip-remove:hover:not(:disabled) {
	@apply opacity-100;
	background-color: color-mix(in oklab, currentcolor 15%, transparent);
}

.select-chip-remove:disabled {
	@apply cursor-default opacity-50;
}

.select-chip-remove:focus-visible {
	outline: 2px solid var(--color-primary);
	outline-offset: 1px;
}
</style>

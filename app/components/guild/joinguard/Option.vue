<template>
	<div class="jg-option" :data-on="checked ? 'true' : undefined">
		<ManaCheckbox
			v-model="checked"
			class="jg-option-check"
			:label="label"
			:description="description"
			:disabled="disabled"
			:aria-describedby="note ? noteId : undefined"
		/>
		<div v-if="checked && $slots.default" class="jg-option-field">
			<slot></slot>
		</div>
		<p v-if="note" :id="noteId" class="jg-option-note">
			<UIcon name="ic:round-info" class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
			<span>{{ note }}</span>
		</p>
	</div>
</template>

<script setup lang="ts">
/**
 * One choice of a Join Guard rule: a framed row with a box, what it does, and,
 * once it is ticked, the field it needs (days, a word, a channel, a role) under
 * it in the same frame. A `note` says why the row is off, in the frame too, so
 * it is never left standing apart at the end of the list.
 */
const checked = defineModel<boolean>({ default: false });

const noteId = useId();

const {
	label,
	description,
	disabled = false,
	note,
} = defineProps<{
	label: string;
	description: string;
	disabled?: boolean;
	note?: string;
}>();
</script>

<style scoped>
@reference "@/assets/css/main.css";

.jg-option {
	@apply overflow-hidden rounded-lg border border-default bg-elevated/40;
	transition: border-color 120ms ease;
}

.jg-option[data-on="true"] {
	border-color: var(--checkbox-border-selected-default);
}

/* The whole padded row is the label, so any part of it ticks the box. */
.jg-option-check {
	@apply flex w-full cursor-pointer items-start gap-3 px-3.5 py-3;
}

.jg-option-check[data-disabled="true"] {
	@apply cursor-not-allowed opacity-60;
}

/* The field sits under the label, past the box, behind a hairline. */
.jg-option-field {
	@apply flex min-w-0 items-center gap-2.5 border-t border-default py-3 pr-3.5 pl-[2.875rem];
}

.jg-option-note {
	@apply flex items-start gap-2 border-t border-default px-3.5 py-2.5 text-xs leading-normal text-muted;
}
</style>

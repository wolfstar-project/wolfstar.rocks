<template>
	<div class="mana-input-field-container" :data-full-width="fullWidth ? 'true' : undefined">
		<div
			class="mana-input-field-wrapper"
			:data-error="hasError ? 'true' : undefined"
			:data-read-only="readOnly ? 'true' : undefined"
			:data-disabled="disabled ? 'true' : undefined"
		>
			<slot></slot>
		</div>
	</div>
</template>

<script setup lang="ts">
/** Mana's `InputField`: the frame that carries an input's border, radius and focus ring. */
const {
	fullWidth = false,
	readOnly = false,
	disabled = false,
	hasError = false,
} = defineProps<{
	fullWidth?: boolean;
	readOnly?: boolean;
	disabled?: boolean;
	hasError?: boolean;
}>();
</script>

<template>
	<ManaField
		v-if="
			props.label ||
			props.description ||
			props.errorMessage ||
			props.helperText ||
			props.successMessage
		"
		:id="props.id"
		:label="props.label"
		:hide-label="props.hideLabel"
		:required="props.required"
		:disabled="props.disabled"
		:description="props.description"
		:helper-text="props.helperText"
		:error-message="props.errorMessage"
		:success-message="props.successMessage"
		:layout="props.layout ?? 'inline'"
	>
		<ManaSwitchControl
			v-model="checked"
			:disabled="props.disabled"
			:has-icon="props.hasIcon"
			:aria-label="props.ariaLabel"
		/>
	</ManaField>
	<ManaSwitchControl
		v-else
		:id="props.id"
		v-model="checked"
		:disabled="props.disabled"
		:has-icon="props.hasIcon"
		:aria-label="props.ariaLabel"
	/>
</template>

<script setup lang="ts">
import type { ManaFieldProps } from "~/composables/useManaField";

/**
 * Mana's `Switch`. With a label, a description or a status message it lays
 * out its own field, the switch first and its label beside it, as the
 * dashboard drew its switches before Mana; without one it reads the ids of
 * the `ManaField` around it, or needs an `aria-label`.
 */
const checked = defineModel<boolean>({ default: false });

const props = defineProps<
	ManaFieldProps & {
		/** Draws a check or a cross in the thumb. */
		hasIcon?: boolean;
		ariaLabel?: string;
	}
>();
</script>

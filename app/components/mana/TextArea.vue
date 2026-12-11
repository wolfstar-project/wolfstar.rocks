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
		:layout="props.layout"
	>
		<ManaTextAreaControl v-model="value" v-bind="{ ...controlProps, ...$attrs }" />
	</ManaField>
	<ManaTextAreaControl
		v-else
		v-model="value"
		v-bind="{ ...controlProps, id: props.id, required: props.required, ...$attrs }"
	/>
</template>

<script setup lang="ts">
import type { ManaFieldProps } from "~/composables/useManaField";

/**
 * Mana's `TextArea`. Other attributes (`placeholder`, `maxlength`, …) reach
 * the `<textarea>`. Without a label it reads the ids of the field around it,
 * or needs an `aria-label`.
 */
defineOptions({ inheritAttrs: false });

const value = defineModel<string>({ default: "" });

const props = withDefaults(
	defineProps<
		ManaFieldProps & {
			rows?: number;
			maxRows?: number;
			autosize?: boolean;
			readonly?: boolean;
		}
	>(),
	{ rows: 3 },
);

const controlProps = computed(() => ({
	rows: props.rows,
	maxRows: props.maxRows,
	autosize: props.autosize,
	readonly: props.readonly,
	disabled: props.disabled,
}));
</script>

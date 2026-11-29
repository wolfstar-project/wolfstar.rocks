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
		<ManaTextInputControl ref="control" v-model="value" v-bind="{ ...controlProps, ...$attrs }">
			<template v-if="$slots.leading" #leading><slot name="leading"></slot></template>
			<template v-if="$slots.trailing" #trailing><slot name="trailing"></slot></template>
		</ManaTextInputControl>
	</ManaField>
	<ManaTextInputControl
		v-else
		ref="control"
		v-model="value"
		v-bind="{ ...controlProps, id: props.id, required: props.required, ...$attrs }"
	>
		<template v-if="$slots.leading" #leading><slot name="leading"></slot></template>
		<template v-if="$slots.trailing" #trailing><slot name="trailing"></slot></template>
	</ManaTextInputControl>
</template>

<script setup lang="ts">
import type { ManaFieldProps } from "~/composables/useManaField";

/**
 * Mana's `TextInput`. Other attributes (`placeholder`, `maxlength`,
 * `autocomplete`, …) reach the `<input>`. Without a label it reads the ids
 * of the `ManaField` around it, or needs an `aria-label`.
 */
defineOptions({ inheritAttrs: false });

const value = defineModel<string>({ default: "" });

const props = withDefaults(
	defineProps<
		ManaFieldProps & {
			type?: "text" | "email" | "password" | "search" | "url" | "tel" | "number";
			size?: "sm" | "md" | "lg";
			fullWidth?: boolean;
			readonly?: boolean;
			clearable?: boolean;
		}
	>(),
	{ fullWidth: true },
);

const control = useTemplateRef("control");
defineExpose({ inputRef: computed(() => control.value?.inputRef ?? null) });

const controlProps = computed(() => ({
	type: props.type,
	size: props.size,
	fullWidth: props.fullWidth,
	readonly: props.readonly,
	disabled: props.disabled,
	clearable: props.clearable,
}));
</script>

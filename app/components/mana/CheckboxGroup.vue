<template>
	<div
		data-mana-component="checkbox-group"
		role="group"
		:aria-label="ariaLabel"
		:aria-labelledby="ariaLabel ? undefined : formField.labelId.value"
		:aria-describedby="formField.ariaAttrs.value?.['aria-describedby']"
	>
		<ManaCheckbox
			v-for="item in items"
			:key="item.value"
			:value="item.value"
			:label="item.label"
			:description="item.description"
			:disabled="isDisabled || item.disabled"
			:variant="variant"
			:model-value="values.includes(item.value)"
			@update:model-value="toggle(item.value, $event)"
		/>
	</div>
</template>

<script setup lang="ts" generic="T extends string">
import { useFormField } from "@nuxt/ui/composables/useFormField";

interface ManaCheckboxItem<V extends string = string> {
	value: V;
	label: string;
	description?: string;
	disabled?: boolean;
}

/** Mana's `CheckboxGroup`: one checkbox per item, the model the ticked values. */
const values = defineModel<T[]>({ default: () => [] });

const {
	items,
	disabled = false,
	ariaLabel,
	variant = "default",
} = defineProps<{
	items: readonly ManaCheckboxItem<T>[];
	disabled?: boolean;
	ariaLabel?: string;
	variant?: "default" | "card";
}>();

// Inside a `UFormField`, the group is named by its label and tells its form
// of a change. `bind: false` keeps the field's id off the boxes, as
// `UCheckboxGroup` does: its label names the group, not one box.
const formField = useFormField({}, { bind: false });
const isDisabled = computed(() => disabled || Boolean(formField.disabled.value));

function toggle(value: T, checked: boolean) {
	values.value = checked
		? [...values.value.filter((entry) => entry !== value), value]
		: values.value.filter((entry) => entry !== value);
	formField.emitFormChange();
	formField.emitFormInput();
}
</script>

<template>
	<fieldset
		data-mana-component="radio-group"
		:aria-describedby="formField.ariaAttrs.value?.['aria-describedby']"
	>
		<legend v-if="legend" :id="`${idPrefix}-legend`" class="mana-radio-group-legend">
			<ManaText as="span" variant="body-sm/medium" color="text-default">
				{{ legend }}
			</ManaText>
		</legend>
		<div
			data-mana-component="BaseRadioGroup"
			role="radiogroup"
			:class="itemsClass"
			:data-orientation="orientation"
			:aria-label="ariaLabel"
			:aria-labelledby="ariaLabel ? undefined : labelledBy"
		>
			<label
				v-for="item in items"
				:key="item.value"
				class="mana-radio-item"
				:data-variant="variant"
				:data-selected="item.value === value ? 'true' : undefined"
				:data-disabled="isDisabled || item.disabled ? 'true' : undefined"
			>
				<input
					ref="radios"
					type="radio"
					class="mana-hidden-visually"
					:name="groupName"
					:value="item.value"
					:checked="item.value === value"
					:disabled="isDisabled || item.disabled"
					:aria-describedby="item.description ? `${idPrefix}-${item.value}` : undefined"
					@change="select(item.value)"
					@focus="formField.emitFormFocus()"
					@blur="formField.emitFormBlur()"
				/>
				<span
					class="mana-radio-indicator"
					:data-checked="item.value === value ? 'true' : undefined"
					aria-hidden="true"
				/>
				<span class="mana-radio-text">
					<ManaText as="span" variant="body-md/medium" color="text-strong">
						{{ item.label }}
					</ManaText>
					<ManaText
						v-if="item.description"
						:id="`${idPrefix}-${item.value}`"
						as="span"
						variant="body-sm/normal"
						color="text-subtle"
					>
						{{ item.description }}
					</ManaText>
				</span>
			</label>
		</div>
	</fieldset>
</template>

<script setup lang="ts" generic="T extends string">
import { useFormField } from "@nuxt/ui/composables/useFormField";

interface ManaRadioItem<V extends string = string> {
	value: V;
	label: string;
	description?: string;
	disabled?: boolean;
}

/**
 * Mana's `RadioGroup` (`packages/svelte/src/lib/inputs/RadioGroup.svelte`):
 * native radios, visually hidden, behind Mana's items, so the arrow keys move
 * the choice as in any radio group. `variant="card"` frames every item, as
 * Nuxt UI's card radios were; `itemsClass` lays the items out (a grid of
 * cards). A `legend` names the group visibly; otherwise `ariaLabel`,
 * `ariaLabelledby` or the label of the `UFormField` around it does.
 */
const value = defineModel<T>();

const {
	items,
	legend,
	ariaLabel,
	ariaLabelledby,
	disabled = false,
	variant = "default",
	orientation = "vertical",
	itemsClass,
} = defineProps<{
	items: readonly ManaRadioItem<T>[];
	legend?: string;
	ariaLabel?: string;
	ariaLabelledby?: string;
	disabled?: boolean;
	variant?: "default" | "card";
	orientation?: "vertical" | "horizontal";
	itemsClass?: string;
}>();

// Inside a `UFormField`, the group is named by its label and tells its form of
// a change. `bind: false` keeps the field's id off the radios: its label names
// the group, not one radio.
const formField = useFormField({}, { bind: false });
const idPrefix = useId();
const groupName = computed(() => formField.name.value ?? idPrefix);
const isDisabled = computed(() => disabled || Boolean(formField.disabled.value));
// The legend names the fieldset; the radio group needs the name too.
const labelledBy = computed(
	() => ariaLabelledby ?? (legend ? `${idPrefix}-legend` : formField.labelId.value),
);
const radios = useTemplateRef<HTMLInputElement[]>("radios");

function select(next: T) {
	if (isDisabled.value) return;
	value.value = next;
	formField.emitFormChange();
	formField.emitFormInput();
	// A parent that keeps the choice as it was gets no re-render, so the
	// native radios are set back to the model by hand.
	void nextTick(() => {
		for (const input of radios.value ?? []) input.checked = input.value === value.value;
	});
}
</script>

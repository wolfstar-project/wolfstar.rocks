<template>
	<button
		:id="id ?? field?.controlId ?? formField.id.value"
		type="button"
		role="switch"
		:aria-checked="checked"
		:aria-label="ariaLabel"
		:aria-labelledby="ariaLabel ? undefined : (field?.labelId ?? formField.labelId.value)"
		:aria-describedby="field?.describedById ?? formField.ariaAttrs.value?.['aria-describedby']"
		:aria-invalid="formField.ariaAttrs.value?.['aria-invalid'] || undefined"
		:disabled="isDisabled"
		data-size="md"
		data-mana-component="switch"
		:data-checked="checked ? 'true' : undefined"
		:data-disabled="isDisabled ? 'true' : undefined"
		@pointerdown="pressed = !isDisabled"
		@pointerup="pressed = false"
		@pointerleave="pressed = false"
		@click="toggle"
	>
		<svg
			class="mana-switch-thumb-svg"
			viewBox="0 0 24 24"
			preserveAspectRatio="xMidYMin meet"
			aria-hidden="true"
		>
			<rect
				class="mana-switch-thumb-rect"
				:x="pressed ? 2 : 4"
				:y="pressed ? 6 : 4"
				:width="pressed ? 20 : 16"
				:height="pressed ? 12 : 16"
				:rx="pressed ? 6 : 8"
			/>
			<svg v-if="hasIcon" viewBox="0 0 24 24" fill="none">
				<g transform="translate(4 4)">
					<path class="mana-switch-thumb-icon" :d="checked ? CHECK_1 : CROSS_1" />
					<path class="mana-switch-thumb-icon" :d="checked ? CHECK_2 : CROSS_2" />
				</g>
			</svg>
		</svg>
	</button>
</template>

<script lang="ts">
const CROSS_1 = "M4.10585 5.3837L5.37864 4.11091L11.884 10.61632L10.6112 11.88912L4.10585 5.3837Z";
const CROSS_2 =
	"M10.61632 4.11091L11.88912 5.3837L5.3837 11.88912L4.11091 10.61632L10.61632 4.11091Z";
const CHECK_1 =
	"M6.31649 11.88304L5.0437 10.61032L11.44792 4.20604L12.72072 5.47883L6.31649 11.88304Z";
const CHECK_2 =
	"M3.26914 8.87224L4.54194 7.59943L7.5588 10.61632L6.28601 11.88912L3.26914 8.87224Z";
</script>

<script setup lang="ts">
import { useFormField } from "@nuxt/ui/composables/useFormField";

/** The switch itself, without a `Field`: `ManaSwitch` adds one when it has a label. */
const checked = defineModel<boolean>({ default: false });

const {
	id,
	disabled = false,
	hasIcon = false,
	ariaLabel,
} = defineProps<{
	/** Overrides the id the surrounding `ManaField` hands down. */
	id?: string;
	disabled?: boolean;
	/** Draws a check or a cross in the thumb. */
	hasIcon?: boolean;
	ariaLabel?: string;
}>();

const field = useManaField();
// Inside one of Nuxt UI's `UFormField`s, the switch takes that field's id,
// label and help as its own and tells its form of a change, as `USwitch` did.
const formField = useFormField({
	get id() {
		return id;
	},
});
const pressed = ref(false);
// A disabled field disables the control inside it.
const isDisabled = computed(
	() => disabled || Boolean(field?.value.disabled) || Boolean(formField.disabled.value),
);

function toggle() {
	if (isDisabled.value) return;
	checked.value = !checked.value;
	formField.emitFormChange();
	formField.emitFormInput();
}
</script>

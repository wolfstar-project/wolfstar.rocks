<template>
	<label
		data-mana-component="checkbox"
		:data-selected="checked || indeterminate ? 'true' : undefined"
		:data-indeterminate="indeterminate ? 'true' : undefined"
		:data-disabled="isDisabled ? 'true' : undefined"
		:data-variant="variant"
		:data-anim="anim"
	>
		<input
			:id="id ?? formField.id.value"
			type="checkbox"
			class="mana-hidden-visually"
			:name="formField.name.value"
			:value="value"
			:checked="checked"
			:indeterminate="indeterminate"
			:disabled="isDisabled"
			:aria-label="ariaLabel"
			:aria-describedby="describedBy"
			:aria-invalid="formField.ariaAttrs.value?.['aria-invalid'] || undefined"
			@change="toggle"
			@focus="formField.emitFormFocus()"
			@blur="formField.emitFormBlur()"
		/>
		<span class="mana-checkbox-box" aria-hidden="true">
			<svg
				class="mana-checkbox-dot-svg"
				width="20"
				height="20"
				viewBox="0 0 20 20"
				fill="none"
			>
				<circle class="mana-checkbox-dot" cx="10" cy="10" r="1.1" fill="currentColor" />
			</svg>
			<svg class="mana-checkbox-stroke" viewBox="0 0 24 24" fill="currentColor">
				<path
					fill-rule="evenodd"
					clip-rule="evenodd"
					d="M19.06 6.94a1.5 1.5 0 0 1 0 2.12l-8 8a1.5 1.5 0 0 1-2.12 0l-4-4a1.5 1.5 0 0 1 2.12-2.12L10 13.88l6.94-6.94a1.5 1.5 0 0 1 2.12 0Z"
				/>
			</svg>
			<svg class="mana-checkbox-dash" viewBox="0 0 24 24" fill="currentColor">
				<rect x="6" y="10.5" width="12" height="3" rx="1.5" />
			</svg>
		</span>
		<span v-if="label || description || $slots.default" class="mana-checkbox-text">
			<span class="mana-checkbox-label">
				<slot>
					<ManaText
						as="span"
						variant="body-sm/medium"
						:color="labelType === 'secondary' ? 'text-subtle' : 'text-default'"
					>
						{{ label }}
					</ManaText>
				</slot>
			</span>
			<ManaText
				v-if="description"
				:id="descriptionId"
				as="span"
				variant="body-xs/normal"
				color="text-subtle"
			>
				{{ description }}
			</ManaText>
		</span>
	</label>
</template>

<script setup lang="ts">
import { useFormField } from "@nuxt/ui/composables/useFormField";

/**
 * Mana's `Checkbox`: a label around a visually hidden checkbox and Mana's
 * animated box. The default slot replaces the label text. `variant="card"`
 * frames it, as Nuxt UI's card checkboxes were; `indeterminate` draws a dash,
 * which Mana's port leaves out.
 */
const checked = defineModel<boolean>({ default: false });

const {
	id,
	disabled = false,
	indeterminate = false,
	label,
	description,
	value,
	ariaLabel,
	ariaDescribedby,
	labelType = "primary",
	variant = "default",
} = defineProps<{
	id?: string;
	disabled?: boolean;
	/** Partly ticked, as a box over a group whose items are not all ticked. */
	indeterminate?: boolean;
	label?: string;
	description?: string;
	value?: string;
	/** Names a checkbox that has no label of its own. */
	ariaLabel?: string;
	/** Ids of text outside the checkbox that describes it, such as a note under the row. */
	ariaDescribedby?: string;
	labelType?: "primary" | "secondary";
	variant?: "default" | "card";
}>();

// Inside one of Nuxt UI's `UFormField`s, the checkbox takes that field's id,
// name, help and error as its own and tells its form of a change, as
// `UCheckbox` did.
const formField = useFormField({
	get id() {
		return id;
	},
});
const descriptionId = useId();
const isDisabled = computed(() => disabled || Boolean(formField.disabled.value));
const describedBy = computed(
	() =>
		[
			description ? descriptionId : undefined,
			ariaDescribedby,
			formField.ariaAttrs.value?.["aria-describedby"],
		]
			.filter(Boolean)
			.join(" ") || undefined,
);

// Mana draws the check in on a tick and out on an untick, never on the first paint.
const anim = ref<"in" | "out">();
watch(checked, (isChecked) => {
	anim.value = isChecked ? "in" : "out";
});

function toggle(event: Event) {
	if (isDisabled.value) return;
	const input = event.target as HTMLInputElement;
	checked.value = input.checked;
	formField.emitFormChange();
	formField.emitFormInput();
	// A parent that keeps the box as it was (a controlled `modelValue`) gets
	// no re-render, so the native box is set back to the model by hand.
	void nextTick(() => {
		input.checked = checked.value;
	});
}
</script>

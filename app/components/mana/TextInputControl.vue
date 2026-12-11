<template>
	<ManaInputField
		:class="frameClass"
		:full-width="fullWidth"
		:read-only="readonly"
		:disabled="isDisabled"
		:has-error="hasError"
	>
		<div
			data-mana-component="text-input"
			:data-size="size"
			:data-has-leading="$slots.leading ? 'true' : undefined"
			:data-has-trailing="$slots.trailing || clearable ? 'true' : undefined"
		>
			<span v-if="$slots.leading" class="mana-text-input-icon"
				><slot name="leading"></slot
			></span>
			<input
				:id="id ?? field?.controlId ?? formField.id.value"
				ref="input"
				:value="value"
				v-bind="inputAttrs"
				:name="formField.name.value"
				:type="type"
				:readonly="readonly"
				:disabled="isDisabled"
				:required="required || field?.required"
				:aria-invalid="hasError || undefined"
				:aria-describedby="describedBy"
				class="mana-text-input-native"
				@input="onInput"
				@compositionend="onInput"
				@change="formField.emitFormChange()"
				@blur="formField.emitFormBlur()"
				@focus="formField.emitFormFocus()"
			/>
			<button
				v-if="clearable && value.length > 0 && !isDisabled && !readonly"
				type="button"
				class="mana-text-input-icon mana-text-input-clear"
				:aria-label="ts('mana.clear')"
				@click="clear"
			>
				<Icon name="ph:x-circle-fill" size="16px" aria-hidden="true" />
			</button>
			<span v-if="$slots.trailing" class="mana-text-input-icon"
				><slot name="trailing"></slot
			></span>
		</div>
	</ManaInputField>
</template>

<script setup lang="ts">
import { useFormField } from "@nuxt/ui/composables/useFormField";

/**
 * The input itself, inside its frame: `ManaTextInput` adds a field around it
 * when it has a label. `class` sizes the frame; other attributes reach the
 * `<input>`.
 */
defineOptions({ inheritAttrs: false });

const value = defineModel<string>({ default: "" });

const {
	id,
	required = false,
	type = "text",
	size = "md",
	fullWidth = true,
	readonly = false,
	disabled = false,
	clearable = false,
	error = false,
} = defineProps<{
	/** Overrides the id the surrounding `ManaField` hands down. */
	id?: string;
	required?: boolean;
	type?: "text" | "email" | "password" | "search" | "url" | "tel" | "number";
	size?: "sm" | "md" | "lg";
	fullWidth?: boolean;
	readonly?: boolean;
	disabled?: boolean;
	clearable?: boolean;
	/** The error state, when the message is shown elsewhere. */
	error?: boolean;
}>();

const { ts } = useI18n();
const attrs = useAttrs();
const frameClass = computed(() => attrs.class);
const inputAttrs = computed(() => {
	const { class: _class, ...rest } = attrs;
	return rest;
});

const field = useManaField();
// Inside one of Nuxt UI's `UFormField`s, the input takes that field's id,
// name, help and error as its own and tells its form of each edit, as
// `UInput` did.
const formField = useFormField({
	get id() {
		return id;
	},
});
// An `aria-describedby` given to the control adds to the field's own.
const describedBy = computed(
	() =>
		[
			field?.value.describedById ?? formField.ariaAttrs.value?.["aria-describedby"],
			attrs["aria-describedby"],
		]
			.filter((id) => typeof id === "string" && id !== "")
			.join(" ") || undefined,
);
const input = useTemplateRef("input");
// A disabled field disables the control inside it.
const isDisabled = computed(
	() => disabled || Boolean(field?.value.disabled) || Boolean(formField.disabled.value),
);
const hasError = computed(
	() =>
		error ||
		Boolean(field?.value.hasError) ||
		Boolean(formField.ariaAttrs.value?.["aria-invalid"]),
);

defineExpose({ inputRef: input });

// Not `v-model`: on a number field Vue would hand the text over as a number.
// As `v-model` does, a composition (an IME) is written once, when it ends.
function onInput(event: Event) {
	if (event instanceof InputEvent && event.isComposing) return;
	value.value = (event.target as HTMLInputElement).value;
	formField.emitFormInput();
}

function clear() {
	value.value = "";
	input.value?.focus();
}
</script>

<template>
	<ManaInputField
		:class="frameClass"
		full-width
		:read-only="readonly"
		:disabled="isDisabled"
		:has-error="hasError"
	>
		<div data-mana-component="text-area">
			<textarea
				:id="id ?? field?.controlId ?? formField.id.value"
				ref="textarea"
				v-model="value"
				v-bind="textareaAttrs"
				:name="formField.name.value"
				:rows="rows"
				:readonly="readonly"
				:disabled="isDisabled"
				:required="required || field?.required"
				:aria-invalid="hasError || undefined"
				:aria-describedby="
					field?.describedById ?? formField.ariaAttrs.value?.['aria-describedby']
				"
				class="mana-text-area-native"
				@input="formField.emitFormInput()"
				@change="formField.emitFormChange()"
				@blur="formField.emitFormBlur()"
				@focus="formField.emitFormFocus()"
			></textarea>
		</div>
	</ManaInputField>
</template>

<script setup lang="ts">
import { useFormField } from "@nuxt/ui/composables/useFormField";

/**
 * The text area itself, inside its frame: `ManaTextArea` adds a field around
 * it when it has a label. `class` sizes the frame; other attributes reach the
 * `<textarea>`. With `autosize` it grows with its text, up to `maxRows`.
 */
defineOptions({ inheritAttrs: false });

const value = defineModel<string>({ default: "" });

const {
	id,
	required = false,
	rows = 3,
	maxRows,
	autosize = false,
	readonly = false,
	disabled = false,
	error = false,
} = defineProps<{
	/** Overrides the id the surrounding `ManaField` hands down. */
	id?: string;
	required?: boolean;
	rows?: number;
	maxRows?: number;
	autosize?: boolean;
	readonly?: boolean;
	disabled?: boolean;
	/** The error state, when the message is shown elsewhere. */
	error?: boolean;
}>();

const attrs = useAttrs();
const frameClass = computed(() => attrs.class);
const textareaAttrs = computed(() => {
	const { class: _class, ...rest } = attrs;
	return rest;
});

const field = useManaField();
// Inside one of Nuxt UI's `UFormField`s, the text area takes that field's
// id, name, help and error as its own, as `UTextarea` did.
const formField = useFormField({
	get id() {
		return id;
	},
});
const textarea = useTemplateRef("textarea");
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

/** Fits the height to the text, between `rows` and `maxRows` lines. */
function resize() {
	const element = textarea.value;
	if (!autosize || !element) return;
	const style = getComputedStyle(element);
	// Before the element is drawn its style is empty: Mana's 20px lines, no padding.
	const lineHeight = Number.parseFloat(style.lineHeight) || 20;
	const padding =
		(Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);
	element.style.height = "auto";
	const minimum = rows * lineHeight + padding;
	const maximum = maxRows ? maxRows * lineHeight + padding : Number.POSITIVE_INFINITY;
	const height = Math.min(Math.max(element.scrollHeight, minimum), maximum);
	element.style.height = `${height}px`;
	element.style.overflowY = element.scrollHeight > maximum ? "auto" : "hidden";
}

watch(value, () => nextTick(resize));
onMounted(resize);
// A narrower box wraps the same text onto more lines: fit it again, on a
// change of width only, since the height is what `resize()` itself sets.
let lastWidth = 0;
useResizeObserver(textarea, ([entry]) => {
	const width = entry?.contentRect.width ?? 0;
	if (width === lastWidth) return;
	lastWidth = width;
	// On the next frame: a height set inside the observer's own callback would
	// be a size change it has not yet delivered, which the browser reports.
	requestAnimationFrame(resize);
});

defineExpose({ textareaRef: textarea });
</script>

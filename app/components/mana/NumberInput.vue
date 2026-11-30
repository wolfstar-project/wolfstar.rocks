<template>
	<ManaTextInput
		v-model="text"
		:disabled="isDisabled"
		type="number"
		:min="min"
		:max="max"
		:step="step"
		:inputmode="Number.isInteger(step) ? 'numeric' : 'decimal'"
		v-bind="$attrs"
		@blur="commit"
		@keydown.enter="commit"
	>
		<template #trailing>
			<span class="mana-number-input-steps">
				<!-- The arrow keys step the field already: the buttons are for the pointer. -->
				<ManaButton
					variant="icon-only"
					size="sm"
					icon="ph:minus-bold"
					tabindex="-1"
					:aria-label="ts('mana.decrement')"
					:disabled="isDisabled || (min !== undefined && model <= min)"
					@click="stepBy(-step)"
				/>
				<ManaButton
					variant="icon-only"
					size="sm"
					icon="ph:plus-bold"
					tabindex="-1"
					:aria-label="ts('mana.increment')"
					:disabled="isDisabled || (max !== undefined && model >= max)"
					@click="stepBy(step)"
				/>
			</span>
		</template>
	</ManaTextInput>
</template>

<script setup lang="ts">
/**
 * Mana's `NumberInput` (`packages/svelte/src/lib/inputs/NumberInput.svelte`):
 * a number field with a decrement and an increment button after it.
 *
 * Unlike Mana's, which clamps on every keystroke, a value outside the range
 * is held only when the field is left (or on Enter), so `1` can be typed on
 * the way to `15` when the minimum is `5`; an empty field then reads as the
 * minimum, or `0`. A value off the step is snapped to it then too. Other
 * attributes, the label among them, reach `ManaTextInput`.
 */
import { formOptionsInjectionKey } from "@nuxt/ui/composables/useFormField";

defineOptions({ inheritAttrs: false });

const model = defineModel<number>({ required: true });

const {
	min,
	max,
	step = 1,
	disabled = false,
} = defineProps<{
	min?: number | undefined;
	max?: number | undefined;
	step?: number | undefined;
	disabled?: boolean | undefined;
}>();

const { ts } = useI18n();

// A disabled field or form around the input disables its buttons too.
const field = useManaField();
// Not `useFormField()`, which would hide the `UFormField` from the input below.
const formOptions = inject(formOptionsInjectionKey, undefined);
const isDisabled = computed(
	() => disabled || Boolean(field?.value.disabled) || Boolean(formOptions?.value.disabled),
);

const text = ref(String(model.value));
watch(model, (value) => {
	if (parse(text.value) !== value) text.value = String(value);
});

function parse(value: string): number | undefined {
	if (value.trim() === "") return undefined;
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : undefined;
}

// The decimals of the step, so `0.1 * 3` is held as `0.3`.
const stepDecimals = computed(() => String(step).split(".")[1]?.length ?? 0);

function snap(value: number): number {
	const base = min ?? 0;
	const snapped = base + Math.round((value - base) / step) * step;
	return Number(snapped.toFixed(stepDecimals.value));
}

function clamp(value: number): number {
	let held = snap(value);
	if (min !== undefined) held = Math.max(min, held);
	if (max !== undefined) held = Math.min(max, held);
	return held;
}

const inRange = (value: number) =>
	(min === undefined || value >= min) && (max === undefined || value <= max);

// A value in range and on the step is the model at once; the rest waits for `commit`.
watch(text, (value) => {
	const parsed = parse(value);
	if (
		parsed !== undefined &&
		inRange(parsed) &&
		snap(parsed) === parsed &&
		parsed !== model.value
	)
		model.value = parsed;
});

function hold(value: number) {
	const held = clamp(value);
	model.value = held;
	text.value = String(held);
	// The parent may round or refuse the value: show the one it kept.
	void nextTick(() => {
		if (parse(text.value) !== model.value) text.value = String(model.value);
	});
}

function commit() {
	const parsed = parse(text.value);
	// A value left as it was, off the step or not, is not rewritten.
	if (parsed !== undefined && parsed === model.value) {
		text.value = String(parsed);
		return;
	}
	hold(parsed ?? min ?? 0);
}

function stepBy(delta: number) {
	hold((parse(text.value) ?? model.value) + delta);
}
</script>

<style>
@layer mana {
	.mana-number-input-steps {
		display: inline-flex;
		gap: 4px;
	}
}
</style>

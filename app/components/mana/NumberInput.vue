<template>
	<ManaTextInput
		v-model="text"
		:disabled="disabled"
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
					:disabled="disabled || (min !== undefined && model <= min)"
					@click="stepBy(-step)"
				/>
				<ManaButton
					variant="icon-only"
					size="sm"
					icon="ph:plus-bold"
					tabindex="-1"
					:aria-label="ts('mana.increment')"
					:disabled="disabled || (max !== undefined && model >= max)"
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
 * minimum, or `0`. Other attributes, the label among them, reach `ManaTextInput`.
 */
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

const text = ref(String(model.value));
watch(model, (value) => {
	if (parse(text.value) !== value) text.value = String(value);
});

function parse(value: string): number | undefined {
	if (value.trim() === "") return undefined;
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : undefined;
}

function clamp(value: number): number {
	let held = value;
	if (min !== undefined) held = Math.max(min, held);
	if (max !== undefined) held = Math.min(max, held);
	return held;
}

const inRange = (value: number) =>
	(min === undefined || value >= min) && (max === undefined || value <= max);

// A value in range is the model at once; the rest waits for `commit`.
watch(text, (value) => {
	const parsed = parse(value);
	if (parsed !== undefined && inRange(parsed) && parsed !== model.value) model.value = parsed;
});

function commit() {
	const held = clamp(parse(text.value) ?? min ?? 0);
	model.value = held;
	text.value = String(held);
}

function stepBy(delta: number) {
	const held = clamp((parse(text.value) ?? model.value) + delta);
	model.value = held;
	text.value = String(held);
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

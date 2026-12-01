<template>
	<!-- The select renders a hidden native `<select>` after its trigger, so the
	     group does not see the trigger as its last field and squares its outer
	     corners too: they are rounded back here. -->
	<UFieldGroup v-if="nuxtUi" class="w-full">
		<UInputNumber
			v-model="amount"
			:min="0"
			:step="1"
			:disabled="disabled"
			:aria-label="label"
			color="neutral"
			:ui="MANA_FIELD_UI"
			:increment="{ color: 'neutral' }"
			:decrement="{ color: 'neutral' }"
			class="min-w-0 flex-1"
		/>
		<USelect
			v-model="unit"
			color="neutral"
			:ui="MANA_FIELD_UI"
			:items="unitItems"
			:disabled="disabled"
			:aria-label="ts('guild_settings.automod.rules.editor.duration_unit_aria', { label })"
			class="w-32 rounded-e-[6px]!"
		/>
	</UFieldGroup>
	<div v-else class="flex w-full gap-2">
		<ManaNumberInput
			v-model="amount"
			:min="0"
			:step="1"
			:disabled="disabled"
			:aria-label="label"
			class="min-w-0 flex-1"
		/>
		<ManaSelect
			v-model="unit"
			:items="unitItems"
			:disabled="disabled"
			:aria-label="ts('guild_settings.automod.rules.editor.duration_unit_aria', { label })"
			class="w-32 shrink-0"
		/>
	</div>
</template>

<script setup lang="ts">
import type { DurationUnit } from "~/utils/duration-units";
/** The duration in milliseconds; `0` when the field is empty. */
const milliseconds = defineModel<number>({ required: true });

const {
	label,
	disabled = false,
	nuxtUi = false,
} = defineProps<{
	/** Accessible name of the amount field. */
	label: string;
	disabled?: boolean;
	/** Draw the fields with Nuxt UI (a joined group) instead of Mana's. */
	nuxtUi?: boolean;
}>();

const { ts } = useI18n();

const UNIT_LABEL_KEYS: Record<DurationUnit, string> = {
	seconds: "select.seconds",
	minutes: "select.minutes",
	hours: "select.hours",
	days: "select.days",
};

const unitItems = computed(() =>
	DURATION_UNITS.map((value) => ({ label: ts(UNIT_LABEL_KEYS[value]), value })),
);

// The unit is the user's choice, so it is kept apart from the model: deriving
// it from the milliseconds would flip `60 seconds` to `1 minute` mid-typing.
const initial = splitDuration(milliseconds.value);
const amount = ref(initial.value);
const unit = ref<DurationUnit>(initial.unit);

watch([amount, unit], ([value, currentUnit]) => {
	milliseconds.value = joinDuration({ unit: currentUnit, value });
});

watch(milliseconds, (value) => {
	if (value === joinDuration({ unit: unit.value, value: amount.value })) return;
	const parts = splitDuration(value, unit.value);
	amount.value = parts.value;
	unit.value = parts.unit;
});
</script>

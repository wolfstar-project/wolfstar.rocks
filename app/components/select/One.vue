<template>
	<div :class="layout === 'row' ? 'select-row' : 'select-field'">
		<label
			:for="fieldId"
			:class="
				hideLabel ? 'sr-only' : layout === 'row' ? 'select-row-label' : 'select-field-label'
			"
		>
			{{ label }}
		</label>
		<div :class="layout === 'row' ? 'select-row-control' : 'w-full'">
			<SelectBase
				:id="fieldId"
				v-model="selected"
				:options
				:kind
				:disabled
				:size="layout === 'row' ? 'sm' : 'md'"
				:placeholder="emptyLabel ?? ts('select.none')"
				:aria-describedby="tooltipTitle ? `${fieldId}-help` : undefined"
				class="w-full"
			/>
		</div>
		<p
			v-if="tooltipTitle"
			:id="`${fieldId}-help`"
			:class="layout === 'field' ? 'select-field-help' : 'sr-only'"
		>
			{{ tooltipTitle }}
		</p>
	</div>
</template>

<script lang="ts">
import type { SelectKind, SelectOption } from "./Base.vue";

interface SelectOneProps {
	/** The label of the field */
	label: string;
	/** The options to choose from */
	options: readonly SelectOption[];
	/** What the options are: plain strings, channels or roles */
	kind?: SelectKind;
	modelValue?: string | null;
	/** Help text: shown under a `field`, read to screen readers in a `row` */
	tooltipTitle?: string;
	/** Disable the field */
	disabled?: boolean;
	/**
	 * `field` stacks the label, a full-width select and the help text. `row`
	 * puts the label on the left and a compact select on the right, for
	 * settings lists. `stacked` is a `field` whose help text is read to screen
	 * readers only, so the select is the last thing in the box and can sit on
	 * a line with a button of its own height.
	 */
	layout?: "field" | "row" | "stacked";
	/** Text shown while nothing is selected */
	emptyLabel?: string;
	/** Keeps the label for screen readers only, for a field a row around it already names. */
	hideLabel?: boolean;
}
</script>

<script setup lang="ts">
const {
	label,
	options,
	kind = "string",
	modelValue = null,
	tooltipTitle,
	disabled = false,
	layout = "field",
	emptyLabel,
	hideLabel = false,
} = defineProps<SelectOneProps>();

const emit = defineEmits<{
	"update:modelValue": [value: string | null];
	"change": [value: string | null];
}>();

const { ts } = useI18n();
const fieldId = useId();

const selected = computed<string | string[] | null>({
	get: () => modelValue,
	set: (value) => {
		const next = typeof value === "string" && value !== "" ? value : null;
		emit("update:modelValue", next);
		emit("change", next);
	},
});
</script>

<style scoped>
@reference "@/assets/css/main.css";

.select-row {
	@apply flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-1.5;
}

.select-row-label {
	@apply min-w-0 flex-[1_1_8rem] text-sm;
}

/* The same width in every row, so a column of rows lines up. It is a box of
   its own because the combobox sizes itself to the wrapper Reka puts around
   it: a percentage on the combobox would be a percentage of its own content. */
.select-row-control {
	@apply min-w-0 flex-[0_1_11rem];
}

.select-field {
	@apply flex min-w-0 flex-col gap-1.5;
}

.select-field-label {
	@apply text-sm font-medium;
}

.select-field-help {
	@apply text-[0.8125rem] leading-normal text-muted;
}
</style>

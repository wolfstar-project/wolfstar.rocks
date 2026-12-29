<template>
	<ManaComboBox
		:id
		v-model="model"
		:items="options"
		:multiple
		:disabled
		:clearable="clearable"
		:max-chips="VISIBLE_CHIPS"
		:placeholder="placeholder ?? ts('select.search')"
		:empty-text="ts('select.nothing_matches')"
		:unknown-label="unknownLabel"
		:aria-label="ariaLabel"
		:aria-describedby="ariaDescribedby"
		:class="[`select-base--${size}`, `select-base--${variant}`]"
	>
		<template #leading="{ item }">
			<img
				v-if="optionOf(item)?.flag"
				:src="optionOf(item)?.flag"
				alt=""
				width="22"
				height="15"
				class="select-flag select-flag--field"
			/>
			<SelectOptionMark :kind :color="optionOf(item)?.color" />
		</template>

		<!-- A channel's category is a heading: it carries Discord's category folder. -->
		<template v-if="kind === 'channel'" #group-leading>
			<UIcon
				name="discord:category"
				class="size-3.5 shrink-0 text-muted"
				aria-hidden="true"
			/>
		</template>

		<template #aside="{ item }">{{ optionOf(item)?.aside }}</template>

		<template #chip-leading="{ item }">
			<SelectOptionMark :kind :color="optionOf(item)?.color" />
		</template>

		<template #item-leading="{ item }">
			<img
				v-if="optionOf(item)?.flag"
				:src="optionOf(item)?.flag"
				alt=""
				width="22"
				height="15"
				class="select-flag"
			/>
			<SelectOptionMark :kind :color="optionOf(item)?.color" />
		</template>

		<template #item-trailing="{ item }">
			<span v-if="optionOf(item)?.note" class="font-mono text-[0.6875rem] text-muted">
				{{ optionOf(item)?.note }}
			</span>
		</template>
	</ManaComboBox>
</template>

<script lang="ts">
export interface SelectOption {
	value: string;
	label: string;
	/** Options that share a group are listed under its heading. */
	group?: string;
	/** Tells two groups of the same name apart, such as two categories called alike. */
	groupId?: string;
	/** Short text set to the right of the label, such as a language code. */
	note?: string;
	/** CSS colour of a role's icon. */
	color?: string;
	/** Picture of a member, shown before their name. */
	avatar?: string;
	/** What to know of the option once chosen, such as a member who left the server. */
	chipNote?: string;
	/** Image of the flag shown before a language's name. */
	flag?: string;
	/** Text set at the far end of the chosen value, such as a language's name in English. */
	aside?: string;
}

/** What the options are, which decides the mark shown in front of each one. */
export type SelectKind = "string" | "channel" | "role" | "member";
</script>

<script setup lang="ts">
/**
 * A choice among a list of strings, channels or roles, on Mana's combobox: the
 * field filters the list as one types. Each option shows the mark of its kind
 * (a channel's #, a role's icon, a member's picture, a language's flag); a stored id whose channel
 * or role is gone still shows, named as unknown, so it can be cleared.
 */
// A multi-select shows this many chips and counts the rest.
const VISIBLE_CHIPS = 4;

const model = defineModel<string | string[] | null>({ required: true });

const {
	options,
	kind = "string",
	multiple = false,
	disabled = false,
	clearable = true,
	size = "md",
	variant = "default",
	placeholder,
	id,
	ariaLabel,
	ariaDescribedby,
} = defineProps<{
	options: readonly SelectOption[];
	kind?: SelectKind;
	multiple?: boolean;
	disabled?: boolean;
	/** Shows a button that empties the field while it holds a value. */
	clearable?: boolean;
	size?: "sm" | "md";
	/** `field` is the 48px select of a settings page. */
	variant?: "default" | "field";
	placeholder?: string;
	id?: string;
	ariaLabel?: string;
	ariaDescribedby?: string;
}>();

const { ts } = useI18n();

const byValue = computed(() => new Map(options.map((option) => [option.value, option])));

function optionOf(item: { value: string }): SelectOption | undefined {
	return byValue.value.get(item.value);
}

function unknownLabel(value: string): string {
	if (kind === "role") return ts("select.unknown_role");
	if (kind === "channel") return ts("select.unknown_channel");
	return value;
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.select-flag {
	@apply h-3.75 w-5.5 shrink-0 rounded-[3px] object-cover ring-1 ring-base-content/14;
}

.select-flag--field {
	@apply h-4.75 w-7 rounded-[4px];
}
</style>

<style>
/* Not scoped: the size classes land on an element inside ManaComboBox, which
   carries no scope id of this component. */
.select-base--sm .mana-input-field-wrapper {
	min-height: 32px;
}

/* A compact select in a settings row is narrow: its chevron and clear button
   take less, so a channel's name and "Mixed" keep their room. */
.select-base--sm .mana-combobox-row {
	gap: 2px;
}

.select-base--sm .mana-select-chevron-btn {
	width: 28px;
}

.select-base--field .mana-input-field-wrapper {
	min-height: 48px;
}
</style>

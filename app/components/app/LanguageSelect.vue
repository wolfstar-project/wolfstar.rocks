<template>
	<USelectMenu
		v-model="model"
		:items="items"
		value-key="value"
		label-key="label"
		:search-input="{ icon: 'ic:round-search', placeholder: ts('select.search') }"
		:id="triggerId"
		:aria-label="ariaLabel"
		:aria-labelledby="ariaLabelledbyIds"
		:aria-describedby="ariaDescribedby"
		:ui="{
			base: 'h-12 ps-2.5 text-base',
			content: 'w-(--reka-combobox-trigger-width) max-w-none',
		}"
	>
		<template v-if="current" #default>
			<span class="flex min-w-0 grow items-center gap-2">
				<img
					v-if="current.flag"
					:src="current.flag"
					alt=""
					width="22"
					height="15"
					class="language-flag language-flag--field"
				/>
				<span class="truncate">{{ current.label }}</span>
				<span v-if="current.aside" class="ms-auto max-w-2/5 truncate ps-2 text-toned">
					{{ current.aside }}
				</span>
			</span>
		</template>

		<template #item-leading="{ item }">
			<img
				v-if="findOption(item)?.flag"
				:src="findOption(item)?.flag"
				alt=""
				width="22"
				height="15"
				class="language-flag"
			/>
		</template>

		<template #item-trailing="{ item }">
			<span v-if="findOption(item)?.note" class="font-mono text-[0.6875rem] text-muted">
				{{ findOption(item)?.note }}
			</span>
		</template>

		<template #empty>{{ ts("select.nothing_matches") }}</template>
	</USelectMenu>
</template>

<script setup lang="ts">
import type { SelectOption } from "~/components/select/Base.vue";

/**
 * The language picker of the preferences, on Nuxt UI's select menu: the
 * preferences open outside the dashboard too, where Mana's styles are not
 * loaded. Each language shows its flag, and the chosen one its English name.
 */
const model = defineModel<string>({ required: true });

const { options, ariaLabel, ariaLabelledby, ariaDescribedby } = defineProps<{
	options: readonly SelectOption[];
	ariaLabel?: string;
	/**
	 * The id of the field's visible label. The trigger then reads it and its own
	 * text, so its name holds the language it shows (WCAG 2.5.3).
	 */
	ariaLabelledby?: string;
	ariaDescribedby?: string;
}>();

const triggerId = useId();
const ariaLabelledbyIds = computed(() =>
	ariaLabelledby ? `${ariaLabelledby} ${triggerId}` : undefined,
);

const { ts } = useI18n();

const items = computed(() => options.map(({ label, value }) => ({ label, value })));
const byValue = computed(() => new Map(options.map((option) => [option.value, option])));
const current = computed(() => byValue.value.get(model.value));

function findOption(item: unknown) {
	if (
		typeof item === "object" &&
		item !== null &&
		"value" in item &&
		typeof item.value === "string"
	) {
		return byValue.value.get(item.value);
	}
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.language-flag {
	@apply h-3.75 w-5.5 shrink-0 rounded-[3px] object-cover ring-1 ring-base-content/14;
}

.language-flag--field {
	@apply h-4.75 w-7 rounded-[4px];
}
</style>

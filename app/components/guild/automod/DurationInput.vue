<template>
	<div class="w-full space-y-2">
		<UInput
			v-if="nuxtUi"
			:model-value="text"
			:disabled="disabled"
			:aria-label="label"
			:aria-invalid="problem !== null"
			:aria-describedby="statusId"
			:placeholder="PLACEHOLDER"
			autocomplete="off"
			spellcheck="false"
			:color="problem === null ? 'neutral' : 'error'"
			:highlight="problem !== null"
			:ui="MANA_FIELD_UI"
			class="w-full"
			@update:model-value="onInput(String($event))"
			@focus="onFocus"
			@blur="settle"
			@keydown.enter="settle"
		/>
		<ManaTextInput
			v-else
			:model-value="text"
			:disabled="disabled"
			:aria-label="label"
			:error="problem !== null"
			:aria-describedby="statusId"
			:placeholder="PLACEHOLDER"
			autocomplete="off"
			spellcheck="false"
			@update:model-value="onInput"
			@focus="onFocus"
			@blur="settle"
			@keydown.enter="settle"
		/>
		<div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
			<div
				role="group"
				:aria-label="
					ts('guild_settings.automod.rules.editor.duration_add_group', { label })
				"
				class="flex flex-wrap gap-1.5"
			>
				<button
					v-for="step in steps"
					:key="step"
					type="button"
					class="duration-step"
					:disabled="disabled"
					@click="add(step)"
				>
					<!-- The name keeps the visible text first (WCAG 2.5.3), then spells it out. -->
					+{{ formatCompactDuration(step)
					}}<ManaHiddenVisually
						>,
						{{
							ts("guild_settings.automod.rules.editor.duration_add", {
								duration: spellDuration(step, locale),
							})
						}}</ManaHiddenVisually
					>
				</button>
			</div>
			<p
				:id="statusId"
				aria-live="polite"
				class="min-w-0 text-xs"
				:class="problem === null ? 'text-muted' : 'text-error'"
			>
				{{ status }}
			</p>
		</div>
	</div>
</template>

<script setup lang="ts">
/** The duration in milliseconds; `0` when the field is empty. */
const milliseconds = defineModel<number>({ required: true });

const {
	label,
	disabled = false,
	nuxtUi = false,
	steps = DEFAULT_STEPS,
} = defineProps<{
	/** Accessible name of the field. */
	label: string;
	disabled?: boolean;
	/** Draw the field with Nuxt UI instead of Mana. */
	nuxtUi?: boolean;
	/** The amounts, in milliseconds, that the `+` buttons add. */
	steps?: readonly number[];
}>();

const { ts } = useI18n();
const { locale } = useAppLocale();
const statusId = useId();

/** The suffixes the field reads are the same in every language. */
const PLACEHOLDER = "1h 20m";

const shown = (value: number) => (value > 0 ? formatCompactDuration(value) : "");

const text = ref(shown(milliseconds.value));
/** What the administrator typed when the field could not read it, until the next edit. */
const problem = ref<string | null>(null);

const reading = computed(() => parseDuration(text.value));

const status = computed(() => {
	if (problem.value !== null) {
		return ts("guild_settings.automod.rules.editor.duration_unreadable", {
			text: problem.value,
		});
	}
	const current = reading.value;
	if (current._tag === "Duration" && current.milliseconds > 0) {
		return spellDuration(current.milliseconds, locale.value);
	}
	return ts("guild_settings.automod.rules.editor.duration_hint");
});

function onInput(value: string) {
	text.value = value;
	problem.value = null;
	const next = parseDuration(value);
	if (next._tag === "Invalid") return;
	const typed = next._tag === "Duration" ? next.milliseconds : 0;
	if (typed !== milliseconds.value) milliseconds.value = typed;
}

/** The duration the field held when it took focus, before any keystroke. */
let atFocus = milliseconds.value;

function onFocus() {
	atFocus = milliseconds.value;
}

// A keystroke can write a duration on its way to text the field cannot read
// (`1` of `1 ora`), so that text puts back the duration from before the
// edit. What the field shows is then always what a save sends. Enter runs it
// too: it submits the editor's form without a blur.
//
// The settled duration is computed once: under `v-model`, `milliseconds`
// keeps the old prop until the parent renders, so reading it back after the
// write would give the duration the keystroke wrote.
function settle() {
	const unreadable = reading.value._tag === "Invalid";
	const settled = unreadable ? atFocus : milliseconds.value;
	if (unreadable) problem.value = text.value.trim();
	milliseconds.value = settled;
	text.value = shown(settled);
	atFocus = settled;
}

function add(step: number) {
	problem.value = null;
	milliseconds.value = Math.max(0, milliseconds.value) + step;
}

watch(milliseconds, (value) => {
	const current = reading.value;
	const held = current._tag === "Duration" ? current.milliseconds : 0;
	if (current._tag !== "Invalid" && held === value) return;
	text.value = shown(value);
});
</script>

<script lang="ts">
const DEFAULT_STEPS = [60_000, 600_000, 3_600_000, 86_400_000] as const;
</script>

<style scoped>
@reference "@/assets/css/main.css";

.duration-step {
	@apply cursor-pointer rounded-full px-2 py-0.5 text-xs font-medium tabular-nums;
	border: 1px solid var(--field-border);
	color: var(--ui-text-toned);
}

.duration-step:hover:not(:disabled) {
	background-color: color-mix(in oklab, var(--field-surface) 60%, transparent);
	color: var(--ui-text-highlighted);
}

.duration-step:focus-visible {
	outline: 2px solid var(--color-primary);
	outline-offset: 2px;
}

.duration-step:disabled {
	@apply cursor-default opacity-50;
}
</style>

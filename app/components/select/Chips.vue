<template>
	<div class="flex min-w-0 flex-col gap-1">
		<p :id="labelId" :class="oneAtATime ? 'sr-only' : 'text-[0.9375rem]'">{{ label }}</p>
		<p v-if="description && !oneAtATime" class="text-[0.8125rem] text-muted">
			{{ description }}
		</p>
		<div v-if="oneAtATime" class="flex max-w-105 gap-2">
			<SelectBase
				v-model="picked"
				class="min-w-0 flex-1"
				:options="unchosen"
				:kind
				:disabled
				:clearable="false"
				:aria-label="label"
				:placeholder="pickLabel"
			/>
			<UButton
				color="primary"
				:disabled="disabled || !picked"
				:aria-label="ts('select.add_to', { name: label })"
				@click="addPicked"
			>
				{{ ts("select.add") }}
			</UButton>
		</div>
		<div
			class="mt-1.5 flex flex-wrap items-center gap-2"
			role="group"
			:aria-labelledby="labelId"
		>
			<span v-if="chosen.length === 0" class="text-[0.8125rem] text-muted">
				{{ emptyLabel ?? ts("select.nothing_chosen") }}
			</span>
			<SelectChip
				v-for="option in chosen"
				:key="option.value"
				:label="option.label"
				:kind
				:color="option.color"
				:avatar="option.avatar"
				:note="option.chipNote"
				:disabled
				@remove="remove(option.value)"
			/>
			<button
				v-if="!oneAtATime"
				type="button"
				class="select-chips-add"
				:disabled
				:aria-label="ts('select.add_to', { name: label })"
				@click="open = true"
			>
				<UIcon name="ic:round-add" class="size-3.5" aria-hidden="true" />
				{{ ts("select.add") }}
			</button>
		</div>
		<p v-if="description && oneAtATime" class="mt-1 text-[0.8125rem] text-muted">
			{{ description }}
		</p>

		<UModal
			v-if="!oneAtATime"
			v-model:open="open"
			:title="dialogTitle ?? label"
			:description="description ?? dialogHelp"
			:ui="{ content: 'sm:max-w-130', body: 'p-0 sm:p-0' }"
		>
			<template #body>
				<div ref="search" class="px-5 pt-1 pb-3">
					<UInput
						v-model="query"
						type="search"
						icon="ic:round-search"
						:placeholder="searchPlaceholder ?? ts('select.search')"
						:aria-label="searchPlaceholder ?? ts('select.search')"
						:aria-describedby="hintId"
						class="w-full"
						@keydown="onSearchKeydown"
					/>
					<p :id="hintId" class="sr-only">{{ ts("select.keyboard_hint") }}</p>
				</div>
				<div
					v-if="chosen.length > 0"
					ref="pickedChips"
					class="select-chips-picked"
					role="group"
					:aria-label="ts('select.selected')"
				>
					<SelectChip
						v-for="(option, index) in chosen"
						:key="option.value"
						:label="option.label"
						:kind
						:color="option.color"
						:avatar="option.avatar"
						:note="option.chipNote"
						@remove="removeInDialog(option.value, index)"
					/>
				</div>
				<div
					ref="list"
					class="select-chips-list"
					:aria-busy="searching"
					@keydown="onListKeydown"
				>
					<!-- The matches of the last search stay until the next one answers. -->
					<p
						v-if="searching && groups.length > 0"
						class="select-chips-searching"
						role="status"
					>
						<UIcon
							name="ic:round-autorenew"
							class="size-4 animate-spin motion-reduce:animate-none"
							aria-hidden="true"
						/>
						{{ ts("select.searching") }}
					</p>
					<div v-if="groups.length === 0" class="select-chips-empty" role="status">
						<UIcon
							:name="emptyIcon"
							class="size-8 text-dimmed"
							:class="{ 'animate-spin motion-reduce:animate-none': searching }"
							aria-hidden="true"
						/>
						<p class="text-sm text-muted">{{ emptyText }}</p>
						<UButton
							v-if="needle && !searching"
							color="neutral"
							variant="soft"
							size="sm"
							@click="clearSearch"
						>
							{{ ts("select.clear_search") }}
						</UButton>
					</div>
					<section
						v-for="group in groups"
						:key="group.key"
						:aria-label="group.name || label"
						class="select-chips-group"
					>
						<h3 v-if="group.name" class="select-chips-heading">
							<button
								type="button"
								class="select-chips-heading-button"
								data-picker-nav
								:aria-expanded="isExpanded(group.key)"
								:aria-controls="`${listId}-${group.index}`"
								@click="toggleGroup(group.key)"
							>
								<UIcon
									name="ic:round-keyboard-arrow-down"
									class="select-chips-chevron size-4 shrink-0"
									aria-hidden="true"
								/>
								<UIcon
									v-if="kind === 'channel'"
									name="discord:category"
									class="size-3.5 shrink-0"
									aria-hidden="true"
								/>
								<span class="min-w-0 truncate">{{ group.name }}</span>
								<span
									v-if="group.picked > 0"
									class="select-chips-heading-count"
									:aria-label="
										ts('select.group_count', {
											picked: group.picked,
											total: group.total,
										})
									"
								>
									{{ group.picked }}/{{ group.total }}
								</span>
							</button>
							<span v-if="categoryToggle" class="select-chips-heading-toggle">
								<span class="text-[0.75rem] text-muted">
									{{ ts("select.group_all") }}
								</span>
								<ManaSwitchControl
									:model-value="group.picked === group.total"
									:aria-label="ts('select.group_all_named', { name: group.name })"
									:disabled
									data-picker-nav
									@update:model-value="toggleGroupAll(group.values, $event)"
								/>
							</span>
						</h3>
						<div v-show="isExpanded(group.key)" :id="`${listId}-${group.index}`">
							<ManaCheckbox
								v-for="option in group.options"
								:key="option.value"
								class="select-chips-row"
								:model-value="chosenSet.has(option.value)"
								@update:model-value="toggle(option.value, $event)"
							>
								<span class="select-chips-row-label">
									<SelectOptionMark
										:kind
										:color="option.color"
										:avatar="option.avatar"
									/>
									<span class="flex min-w-0 flex-col leading-tight">
										<span class="truncate">{{ option.label }}</span>
										<!-- A member's username under their display name. -->
										<span
											v-if="option.note"
											class="truncate text-[0.75rem] text-muted"
										>
											{{ option.note }}
										</span>
									</span>
								</span>
							</ManaCheckbox>
						</div>
					</section>
					<p
						v-if="remote && listHint && !needle && !searching && groups.length > 0"
						class="select-chips-hint"
					>
						{{ listHint }}
					</p>
				</div>
			</template>

			<template #footer>
				<div class="flex w-full flex-wrap items-center gap-2.5">
					<span class="text-[0.8125rem] text-muted" aria-live="polite">
						{{
							countLabel
								? countLabel(model.length)
								: tc("select.selected_count", model.length)
						}}
					</span>
					<span class="grow"></span>
					<UButton
						color="neutral"
						variant="ghost"
						:disabled="model.length === 0"
						@click="model = []"
					>
						{{ ts("select.clear") }}
					</UButton>
					<UButton color="primary" @click="open = false">{{ ts("select.done") }}</UButton>
				</div>
			</template>
		</UModal>
	</div>
</template>

<script setup lang="ts">
import type { SelectKind, SelectOption } from "./Base.vue";

/**
 * A list of channels or roles shown as removable chips, picked in a dialog of
 * checkboxes. For lists that are read more often than they change, such as the
 * channels a log or a rule leaves alone.
 */
const model = defineModel<string[]>({ required: true });
/** What is typed in the dialog's search. Bind it to follow the search from outside. */
const query = defineModel<string>("query", { default: "" });
/** Whether the dialog is open. Bind it to know when to load a `remote` list. */
const open = defineModel<boolean>("open", { default: false });

const {
	label,
	description,
	options,
	kind = "channel",
	disabled = false,
	emptyLabel,
	dialogTitle,
	searchPlaceholder,
	countLabel,
	oneAtATime = false,
	categoryToggle = false,
	remote = false,
	loading = false,
	resolved = [],
	idleText,
	listHint,
} = defineProps<{
	label: string;
	description?: string;
	options: readonly SelectOption[];
	kind?: SelectKind;
	disabled?: boolean;
	/** Shown in place of the chips while the list is empty. */
	emptyLabel?: string;
	dialogTitle?: string;
	searchPlaceholder?: string;
	/** The dialog's footer: how many are chosen, in words. */
	countLabel?: (count: number) => string;
	/**
	 * Picks with a select and a button above the chips instead of the dialog,
	 * where a heading already names the list.
	 */
	oneAtATime?: boolean;
	/**
	 * Puts a switch in each category's heading that picks or clears all its
	 * channels at once. The rows stay pickable one by one.
	 */
	categoryToggle?: boolean;
	/**
	 * The list is too long to hold, so the parent searches it: `options` are the
	 * matches of `v-model:query` and are listed as they come, and nothing is
	 * listed before something is typed, unless the parent lists a first page
	 * of them (`listHint` then tells it is only a part).
	 */
	remote?: boolean;
	/** For `remote`: a search is under way. */
	loading?: boolean;
	/** For `remote`: how the chosen values read, since they need not be among `options`. */
	resolved?: readonly SelectOption[];
	/** For `remote`: shown in the dialog while nothing is listed and nothing is typed. */
	idleText?: string;
	/** For `remote`: shown under a list of first matches, before something is typed. */
	listHint?: string;
}>();

const { ts, tc } = useI18n();
const labelId = useId();
const listId = useId();
const hintId = useId();
// Category headings the administrator folded, by name.
const collapsed = ref(new Set<string>());
const searchRef = useTemplateRef<HTMLElement>("search");
const listRef = useTemplateRef<HTMLElement>("list");

watch(open, (isOpen) => {
	if (!isOpen) return;
	query.value = "";
	collapsed.value = new Set();
});

const byValue = computed(
	() => new Map([...resolved, ...options].map((option) => [option.value, option])),
);
const chosenSet = computed(() => new Set(model.value));

function unknownLabel(value: string): string {
	if (kind === "member") return value;
	return ts(kind === "role" ? "select.unknown_role" : "select.unknown_channel");
}

// A stored id whose channel, role or member is gone still shows, so it can be removed.
const chosen = computed<SelectOption[]>(() =>
	model.value.map(
		(value) =>
			byValue.value.get(value) ?? {
				label: unknownLabel(value),
				value,
			},
	),
);

const dialogHelp = computed(() => {
	if (kind === "role") return ts("select.dialog_help_role");
	if (kind === "member") return ts("select.dialog_help_member");
	return ts("select.dialog_help_channel");
});

// What one types is matched without the `#` or `@` Discord writes before a name.
const needle = computed(() => query.value.trim().replace(/^[#@]/, "").toLowerCase());

function matches(option: SelectOption): boolean {
	// A remote list holds the matches already.
	if (remote || !needle.value) return true;
	return (
		option.label.toLowerCase().includes(needle.value) ||
		(option.group?.toLowerCase().includes(needle.value) ?? false)
	);
}

const groups = computed(() => {
	const result = new Map<string, { name: string; all: SelectOption[]; shown: SelectOption[] }>();
	for (const option of options) {
		const name = option.group ?? "";
		// Two categories can share a name: their id keeps them apart.
		const key = option.groupId ?? name;
		const group = result.get(key) ?? { name, all: [], shown: [] };
		group.all.push(option);
		if (matches(option)) group.shown.push(option);
		result.set(key, group);
	}
	return Array.from(result, ([key, group], index) => ({
		index,
		key,
		name: group.name,
		options: group.shown,
		total: group.all.length,
		values: group.all.map((option) => option.value),
		picked: group.all.filter((option) => chosenSet.value.has(option.value)).length,
	})).filter((group) => group.options.length > 0);
});

// A remote list is empty until the parent has loaded it; a local one is empty when nothing matches.
const searching = computed(() => remote && loading);
const emptyIcon = computed(() => {
	if (searching.value) return "ic:round-autorenew";
	return remote && !needle.value ? "ic:round-search" : "ic:round-search-off";
});
const emptyText = computed(() => {
	if (searching.value) return ts("select.searching");
	if (remote && !needle.value) return idleText ?? ts("select.nothing_matches");
	if (!needle.value) return ts("select.nothing_matches");
	const values = { query: query.value.trim() };
	if (kind === "role") return ts("select.no_role_matches", values);
	if (kind === "member") return ts("select.no_member_matches", values);
	return ts("select.no_channel_matches", values);
});

// A search shows every match, folded category or not.
function isExpanded(name: string): boolean {
	return needle.value !== "" || !collapsed.value.has(name);
}

function toggleGroup(name: string) {
	const next = new Set(collapsed.value);
	if (!next.delete(name)) next.add(name);
	collapsed.value = next;
}

function toggle(value: string, on: boolean) {
	model.value = on
		? [...model.value.filter((entry) => entry !== value), value]
		: model.value.filter((entry) => entry !== value);
}

function toggleGroupAll(values: readonly string[], on: boolean) {
	const rest = model.value.filter((entry) => !values.includes(entry));
	model.value = on ? [...rest, ...values] : rest;
}

function remove(value: string) {
	model.value = model.value.filter((entry) => entry !== value);
}

const pickedChipsRef = useTemplateRef<HTMLElement>("pickedChips");

// The removed chip's button had the focus: it goes to the chip that takes its
// place, or to the search once no chip is left.
async function removeInDialog(value: string, index: number) {
	remove(value);
	await nextTick();
	const buttons = pickedChipsRef.value?.querySelectorAll<HTMLElement>("button") ?? [];
	const next = buttons[Math.min(index, buttons.length - 1)];
	if (next) next.focus();
	else focusSearch();
}

function focusSearch() {
	searchRef.value?.querySelector("input")?.focus();
}

function clearSearch() {
	query.value = "";
	focusSearch();
}

// The rows and category headings the arrow keys move between, in order.
function navigable(): HTMLElement[] {
	return Array.from(
		listRef.value?.querySelectorAll<HTMLElement>(
			"[data-picker-nav], [data-mana-component='checkbox'] input",
		) ?? [],
	).filter((element) => element.closest("[style*='display: none']") === null);
}

function onSearchKeydown(event: KeyboardEvent) {
	// Enter or an arrow that confirms an input method's text is not a command.
	if (event.isComposing) return;
	if (event.key === "ArrowDown") {
		event.preventDefault();
		// The first row, or the first heading when every category is folded.
		const items = navigable();
		(items.find((element) => element.matches("input")) ?? items[0])?.focus();
	} else if (event.key === "Enter" && needle.value) {
		// Enter ticks the first match, as Discord's own pickers do. It never
		// unticks one: the administrator did not point at it.
		event.preventDefault();
		// A remote list still holds the last search's matches while the next one is under way.
		if (remote && loading) return;
		const first = groups.value[0]?.options[0];
		if (first && !chosenSet.value.has(first.value)) toggle(first.value, true);
	}
}

function onListKeydown(event: KeyboardEvent) {
	const items = navigable();
	const current = event.target instanceof HTMLElement ? items.indexOf(event.target) : -1;
	if (current === -1) return;
	let next: number;
	switch (event.key) {
		case "ArrowDown":
			next = Math.min(current + 1, items.length - 1);
			break;
		case "ArrowUp":
			if (current === 0) {
				event.preventDefault();
				focusSearch();
				return;
			}
			next = current - 1;
			break;
		case "Home":
			next = 0;
			break;
		case "End":
			next = items.length - 1;
			break;
		default:
			return;
	}
	event.preventDefault();
	items[next]?.focus();
}

const picked = ref<string | string[] | null>(null);
const unchosen = computed(() => options.filter((option) => !model.value.includes(option.value)));
const pickLabel = computed(() => ts(kind === "role" ? "select.pick_role" : "select.pick_channel"));

function addPicked() {
	if (typeof picked.value !== "string") return;
	toggle(picked.value, true);
	picked.value = null;
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.select-chips-add {
	@apply inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-transparent px-3 text-[0.8125rem] font-semibold;
	border: 1px dashed var(--field-border);
	color: var(--ui-text-toned);
}

.select-chips-add:hover:not(:disabled) {
	background-color: var(--field-surface);
}

.select-chips-add:disabled {
	@apply cursor-default opacity-50;
}

.select-chips-add:focus-visible,
.select-chips-heading-button:focus-visible {
	outline: 2px solid var(--color-primary);
	outline-offset: 1px;
}

.select-chips-picked {
	@apply flex max-h-24 flex-wrap gap-1.5 overflow-y-auto border-t px-5 py-2.5;
	border-color: var(--home-border-subtle);
}

.select-chips-list {
	@apply max-h-[min(60vh,32rem)] overflow-y-auto border-t px-3 pb-3;
	border-color: var(--home-border-subtle);
}

.select-chips-searching {
	@apply flex items-center gap-2 px-2 pt-2 text-[0.8125rem] text-muted;
}

.select-chips-group + .select-chips-group {
	@apply mt-1;
}

/* The heading stays at the top while its category scrolls under it. */
.select-chips-heading {
	@apply sticky top-0 z-1 flex items-center gap-2 pt-2 pr-2;
	/* The dialog's own surface, so the rows scroll under an opaque heading. */
	background-color: var(--popover-surface);
}

.select-chips-heading-button {
	@apply flex min-w-0 flex-1 cursor-pointer items-center gap-1 rounded-[4px] border-0 bg-transparent px-1 py-1 text-left console-label;
}

.select-chips-heading-button:hover {
	color: var(--ui-text);
}

.select-chips-heading-button[aria-expanded="false"] .select-chips-chevron {
	transform: rotate(-90deg);
}

.select-chips-chevron {
	transition: transform 150ms ease;
}

@media (prefers-reduced-motion: reduce) {
	.select-chips-chevron {
		transition: none;
	}
}

.select-chips-heading-toggle {
	@apply flex shrink-0 items-center gap-2;
}

.select-chips-heading-count {
	@apply ml-auto rounded-full bg-primary/15 px-1.5 py-px text-[0.6875rem] font-semibold tracking-normal text-primary theme-light:text-default;
}

.select-chips-empty {
	@apply flex flex-col items-center gap-2 px-4 py-8 text-center;
}

.select-chips-row {
	@apply flex min-h-11 cursor-pointer items-center gap-3 rounded-[5px] px-2;
}

.select-chips-row:hover {
	background-color: color-mix(in oklab, var(--field-surface) 50%, transparent);
}

.select-chips-row[data-selected="true"] {
	background-color: color-mix(in oklab, var(--color-primary) 10%, transparent);
}

.select-chips-row :deep(.mana-checkbox-text),
.select-chips-row :deep(.mana-checkbox-label) {
	@apply min-w-0 flex-1;
}

.select-chips-hint {
	@apply px-3 py-2 text-[0.75rem] text-muted;
}

.select-chips-row-label {
	@apply flex min-w-0 items-center gap-2 text-[0.9375rem];
}
</style>

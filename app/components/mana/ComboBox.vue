<template>
	<ComboboxRoot
		class="mana-combobox-root"
		:model-value="value"
		v-model:open="open"
		:multiple
		:disabled="isDisabled"
		:ignore-filter
		:reset-search-term-on-blur="!ignoreFilter"
		:reset-search-term-on-select="!multiple"
		:name="formField.name.value"
		:required="required || field?.required"
		@update:model-value="select"
	>
		<div
			data-mana-component="combobox"
			:data-full-width="fullWidth ? 'true' : undefined"
			:data-multiple="multiple ? 'true' : undefined"
			:class="attrs.class"
		>
			<ComboboxAnchor as="div" class="mana-combobox-anchor">
				<ManaInputField
					:full-width="fullWidth"
					:disabled="isDisabled"
					:has-error="hasError"
				>
					<div class="mana-combobox-row">
						<ul
							v-if="multiple && chosen.length > 0"
							class="mana-tag-list mana-combobox-tags"
						>
							<li v-for="item in visibleChips" :key="item.value">
								<span
									data-mana-component="tag"
									data-size="sm"
									data-variant="default"
								>
									<slot name="chip-leading" :item="item" />
									<ManaText
										as="span"
										variant="body-sm/medium"
										color="currentColor"
									>
										{{ item.label }}
									</ManaText>
									<button
										v-if="!isDisabled"
										type="button"
										class="mana-tag-remove"
										:aria-label="ts('mana.remove', { name: item.label })"
										@click.stop="remove(item.value)"
									>
										<UIcon
											name="ic:round-close"
											class="size-3"
											aria-hidden="true"
										/>
									</button>
								</span>
							</li>
							<li v-if="hiddenChips > 0" class="mana-combobox-more">
								<ManaText as="span" variant="body-xs/medium" color="text-subtle">
									+{{ hiddenChips }}
								</ManaText>
							</li>
						</ul>
						<span
							v-if="!multiple && first && $slots.leading"
							class="mana-combobox-leading"
						>
							<slot name="leading" :item="first" :open="open" />
						</span>
						<ComboboxInput
							v-model="searchTerm"
							:id="id ?? field?.controlId ?? formField.id.value"
							v-bind="inputAttrs"
							class="mana-text-input-native mana-combobox-input"
							:display-value="displayValue"
							:placeholder="
								chosen.length > 0 && multiple ? undefined : placeholderText
							"
							:aria-label="ariaLabel"
							:aria-describedby="describedBy"
							:aria-invalid="hasError || undefined"
							autocomplete="off"
							@focus="formField.emitFormFocus()"
							@blur="formField.emitFormBlur()"
						/>
						<span
							v-if="!multiple && first && $slots.aside && !open"
							class="mana-combobox-aside"
						>
							<slot name="aside" :item="first" />
						</span>
						<ManaSpinner
							v-if="loading"
							type="spinningCircle"
							class="mana-combobox-spinner"
						/>
						<button
							v-if="clearable && chosen.length > 0 && !isDisabled"
							type="button"
							class="mana-combobox-clear"
							:aria-label="ts('mana.clear')"
							@click="clear"
						>
							<UIcon name="ic:round-cancel" class="size-4.5" aria-hidden="true" />
						</button>
						<ComboboxTrigger
							v-if="!isDisabled"
							class="mana-select-chevron-btn"
							tabindex="-1"
							aria-hidden="true"
						>
							<UIcon
								name="ic:round-keyboard-arrow-down"
								class="mana-select-chevron"
								:class="{ 'mana-select-chevron--open': open }"
								aria-hidden="true"
							/>
						</ComboboxTrigger>
					</div>
				</ManaInputField>
			</ComboboxAnchor>
		</div>

		<ComboboxPortal>
			<ComboboxContent
				position="popper"
				side="bottom"
				:side-offset="4"
				:align
				class="mana-select-dropdown mana-combobox-content"
				:class="contentClass"
			>
				<ComboboxViewport
					data-mana-component="listbox"
					:style="{
						maxHeight: `calc(var(--select-option-height, 40px) * ${maxOptionsVisible} + var(--space-4) * 2)`,
					}"
				>
					<div v-if="loading && items.length === 0" class="mana-listbox-empty">
						<ManaSpinner type="spinningCircle" />
					</div>
					<ComboboxEmpty v-else class="mana-listbox-empty">
						<ManaText as="span" variant="body-sm/normal" color="text-subtle">
							{{ emptyText ?? ts("mana.no_results") }}
						</ManaText>
					</ComboboxEmpty>
					<ComboboxGroup v-for="group in groups" :key="group.name">
						<ComboboxLabel
							v-if="group.name"
							class="mana-listbox-group-label flex items-center gap-1.5"
						>
							<slot name="group-leading" :group="group.name" />
							<ManaText as="span" variant="footnote/semibold" color="text-muted">
								{{ group.name }}
							</ManaText>
						</ComboboxLabel>
						<ComboboxItem
							v-for="item in group.items"
							:key="item.value"
							:value="item.value"
							:text-value="`${item.label} ${item.description ?? ''}`"
							:disabled="item.disabled"
							class="mana-listbox-option"
							:aria-disabled="item.disabled || undefined"
						>
							<div class="mana-listbox-option-content">
								<span
									v-if="multiple || $slots['item-leading']"
									class="mana-listbox-option-leading"
								>
									<!-- Mana's checkbox, drawn only: the option is what is chosen. -->
									<span
										v-if="multiple"
										data-mana-component="checkbox"
										class="mana-combobox-check"
										:data-selected="isChosen(item.value) ? 'true' : undefined"
										aria-hidden="true"
									>
										<span class="mana-checkbox-box">
											<svg
												class="mana-checkbox-stroke"
												viewBox="0 0 24 24"
												fill="currentColor"
											>
												<path
													fill-rule="evenodd"
													clip-rule="evenodd"
													d="M19.06 6.94a1.5 1.5 0 0 1 0 2.12l-8 8a1.5 1.5 0 0 1-2.12 0l-4-4a1.5 1.5 0 0 1 2.12-2.12L10 13.88l6.94-6.94a1.5 1.5 0 0 1 2.12 0Z"
												/>
											</svg>
										</span>
									</span>
									<slot
										name="item-leading"
										:item="item"
										:selected="isChosen(item.value)"
									/>
								</span>
								<span class="mana-listbox-option-text">
									<ManaText
										as="span"
										variant="body-md/normal"
										color="currentColor"
										:line-clamp="1"
										class="mana-listbox-option-label"
									>
										<slot name="item-label" :item="item">{{ item.label }}</slot>
									</ManaText>
									<ManaText
										v-if="item.description"
										as="span"
										variant="body-xs/normal"
										color="text-subtle"
										:line-clamp="1"
										class="mana-listbox-option-description"
									>
										{{ item.description }}
									</ManaText>
								</span>
								<span v-if="$slots['item-trailing']" class="mana-combobox-trailing">
									<slot name="item-trailing" :item="item" />
								</span>
							</div>
							<div
								v-if="!multiple"
								class="mana-listbox-selected-icon"
								aria-hidden="true"
							>
								<ComboboxItemIndicator>
									<UIcon name="ic:round-check" class="size-4" />
								</ComboboxItemIndicator>
							</div>
						</ComboboxItem>
					</ComboboxGroup>
				</ComboboxViewport>
			</ComboboxContent>
		</ComboboxPortal>
	</ComboboxRoot>
</template>

<script lang="ts">
interface ManaComboBoxItem {
	value: string;
	label: string;
	/** Items that share a group are listed under its heading. */
	group?: string;
	/** A second line under the label, searched with it. */
	description?: string;
	disabled?: boolean;
}
</script>

<script setup lang="ts" generic="Item extends ManaComboBoxItem">
import { useFormField } from "@nuxt/ui/composables/useFormField";
import {
	ComboboxAnchor,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxGroup,
	ComboboxInput,
	ComboboxItem,
	ComboboxItemIndicator,
	ComboboxLabel,
	ComboboxPortal,
	ComboboxRoot,
	ComboboxTrigger,
	ComboboxViewport,
} from "reka-ui";

/**
 * Mana's `ComboBox` (`packages/svelte/src/lib/selection/ComboBox.svelte`): a
 * field you type in to filter a list of options, Mana's chips for the values of
 * a multiple choice, on Reka UI's combobox so the keyboard and screen readers
 * work as in a native one. Items with a `group` are listed under its heading.
 * `ignoreFilter` leaves the filtering to the parent, which reads
 * `v-model:search-term` (a search on the server). `class` sizes the field;
 * other attributes reach the input.
 */
defineOptions({ inheritAttrs: false });

const value = defineModel<string | string[] | null>({ required: true });
const searchTerm = defineModel<string>("searchTerm", { default: "" });
const open = defineModel<boolean>("open", { default: false });

const {
	items,
	multiple = false,
	disabled = false,
	clearable = false,
	loading = false,
	ignoreFilter = false,
	required = false,
	error = false,
	fullWidth = true,
	maxOptionsVisible = 6,
	maxChips = 4,
	align = "start",
	id,
	placeholder,
	emptyText,
	ariaLabel,
	ariaDescribedby,
	contentClass,
	unknownLabel,
} = defineProps<{
	items: readonly Item[];
	multiple?: boolean;
	disabled?: boolean;
	/** Shows a button that empties the field while it holds a value. */
	clearable?: boolean;
	/** Shows a spinner, and in an empty list in place of "nothing matches". */
	loading?: boolean;
	/** The parent filters the items itself, from `searchTerm`. */
	ignoreFilter?: boolean;
	required?: boolean;
	/** The error state, when the message is shown elsewhere. */
	error?: boolean;
	fullWidth?: boolean;
	/** How many options show before the list scrolls. */
	maxOptionsVisible?: number;
	/** A multiple choice shows this many chips and counts the rest. */
	maxChips?: number;
	align?: "start" | "center" | "end";
	id?: string;
	placeholder?: string;
	emptyText?: string;
	ariaLabel?: string;
	ariaDescribedby?: string;
	/** Classes for the list's popover, to size it. */
	contentClass?: string;
	/** The label of a value that no item holds any more (a deleted channel). */
	unknownLabel?: (value: string) => string;
}>();

const { ts } = useI18n();
const attrs = useAttrs();
const inputAttrs = computed(() => {
	const { class: _class, ...rest } = attrs;
	return rest;
});

const field = useManaField();
// Inside a `UFormField` the input takes that field's id, name, help and error,
// and tells its form of each change, as `USelectMenu` did.
const formField = useFormField({
	get id() {
		return id;
	},
});
const isDisabled = computed(
	() => disabled || Boolean(field?.value.disabled) || Boolean(formField.disabled.value),
);
const hasError = computed(
	() =>
		error ||
		Boolean(field?.value.hasError) ||
		Boolean(formField.ariaAttrs.value?.["aria-invalid"]),
);
const describedBy = computed(
	() =>
		[
			ariaDescribedby,
			field?.value.describedById,
			formField.ariaAttrs.value?.["aria-describedby"],
		]
			.filter(Boolean)
			.join(" ") || undefined,
);
const placeholderText = computed(() => placeholder ?? ts("mana.select_placeholder"));

const byValue = computed(() => new Map(items.map((item) => [item.value, item])));
const selectedValues = computed(() => {
	const current = value.value;
	if (Array.isArray(current)) return current;
	return current ? [current] : [];
});
// A stored value whose item is gone is still shown, so it can be cleared.
const chosen = computed(() =>
	selectedValues.value.map(
		(selected) =>
			byValue.value.get(selected) ??
			({ label: unknownLabel?.(selected) ?? selected, value: selected } as Item),
	),
);
const first = computed(() => chosen.value[0]);
const visibleChips = computed(() => chosen.value.slice(0, maxChips));
const hiddenChips = computed(() => Math.max(0, chosen.value.length - maxChips));

/** One list per group, in the order the groups first appear. */
const groups = computed(() => {
	const map = new Map<string, Item[]>();
	for (const item of items) {
		const name = item.group ?? "";
		const list = map.get(name);
		if (list) list.push(item);
		else map.set(name, [item]);
	}
	return Array.from(map, ([name, list]) => ({ name, items: list }));
});

// The single choice reads its label in the field while it is not being typed in.
function displayValue(selected: unknown): string {
	if (multiple || typeof selected !== "string") return "";
	return chosen.value.find((item) => item.value === selected)?.label ?? "";
}

function isChosen(candidate: string): boolean {
	return selectedValues.value.includes(candidate);
}

// Reka's list can toggle a single choice off (its default selection behavior);
// a single choice keeps its value, and only the clear button empties it.
function select(next: string | string[] | null | undefined) {
	if (!multiple && next == null) return;
	value.value = next ?? [];
	onChange();
}

function onChange() {
	formField.emitFormChange();
	formField.emitFormInput();
}

function remove(removed: string) {
	value.value = selectedValues.value.filter((entry) => entry !== removed);
	onChange();
}

function clear() {
	value.value = multiple ? [] : null;
	searchTerm.value = "";
	onChange();
}
</script>

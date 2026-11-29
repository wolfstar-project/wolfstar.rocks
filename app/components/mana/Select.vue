<template>
	<SelectRoot
		v-model="value"
		v-model:open="open"
		:disabled="isDisabled"
		:required="required || field?.required"
		:name="formField.name.value"
		@update:model-value="formField.emitFormChange()"
	>
		<div
			data-mana-component="select"
			:data-full-width="fullWidth ? 'true' : undefined"
			:class="attrs.class"
		>
			<ManaInputField :full-width="fullWidth" :disabled="isDisabled" :has-error="hasError">
				<SelectTrigger
					:id="id ?? field?.controlId ?? formField.id.value"
					v-bind="triggerAttrs"
					data-mana-component="select-input-field"
					:data-disabled="isDisabled ? 'true' : undefined"
					:data-inert="isDisabled ? 'true' : undefined"
					:data-open="open ? 'true' : undefined"
					:aria-invalid="hasError || undefined"
					:aria-describedby="
						field?.describedById ?? formField.ariaAttrs.value?.['aria-describedby']
					"
					@blur="formField.emitFormBlur()"
					@focus="formField.emitFormFocus()"
				>
					<div class="mana-select-button">
						<div v-if="selected" class="mana-select-single-option">
							<UIcon
								v-if="selected.icon"
								:name="selected.icon"
								class="size-4 shrink-0 text-(--icon-subtle)"
								aria-hidden="true"
							/>
							<ManaText
								as="span"
								variant="body-md/normal"
								color="text-strong"
								:line-clamp="1"
							>
								{{ selected.label }}
							</ManaText>
						</div>
						<div v-else class="mana-select-placeholder">
							<ManaText
								as="span"
								variant="body-md/normal"
								color="currentColor"
								:line-clamp="1"
							>
								{{ placeholder ?? ts("mana.select_placeholder") }}
							</ManaText>
						</div>
					</div>
					<span class="mana-select-chevron-btn" aria-hidden="true">
						<UIcon
							name="ic:round-keyboard-arrow-down"
							class="mana-select-chevron"
							:class="{ 'mana-select-chevron--open': open }"
						/>
					</span>
				</SelectTrigger>
			</ManaInputField>
		</div>

		<SelectPortal>
			<SelectContent
				position="popper"
				side="bottom"
				:side-offset="4"
				class="mana-select-dropdown mana-select-content"
			>
				<SelectViewport
					data-mana-component="listbox"
					:data-scrollable="items.length > maxOptionsVisible ? 'true' : undefined"
					:style="{
						maxHeight: `calc(var(--select-option-height, 40px) * ${maxOptionsVisible} + var(--space-4) * 2)`,
					}"
				>
					<SelectItem
						v-for="item of items"
						:key="String(item.value)"
						:value="item.value"
						:disabled="item.disabled"
						class="mana-listbox-option"
						:aria-disabled="item.disabled || undefined"
					>
						<div class="mana-listbox-option-content">
							<span v-if="item.icon" class="mana-listbox-option-leading">
								<UIcon :name="item.icon" class="size-4" aria-hidden="true" />
							</span>
							<span class="mana-listbox-option-text">
								<SelectItemText as-child>
									<ManaText
										as="span"
										variant="body-md/normal"
										color="currentColor"
										:line-clamp="1"
										class="mana-listbox-option-label"
									>
										{{ item.label }}
									</ManaText>
								</SelectItemText>
								<ManaText
									v-if="item.description"
									as="span"
									variant="body-xs/normal"
									color="text-subtle"
									class="mana-listbox-option-description"
								>
									{{ item.description }}
								</ManaText>
							</span>
						</div>
						<div class="mana-listbox-selected-icon" aria-hidden="true">
							<SelectItemIndicator>
								<UIcon name="ic:round-check" class="size-4" />
							</SelectItemIndicator>
						</div>
					</SelectItem>
				</SelectViewport>
			</SelectContent>
		</SelectPortal>
	</SelectRoot>
</template>

<script setup lang="ts" generic="T extends string | number | null">
import type { ManaSelectOption } from "~/utils/mana";
import { useFormField } from "@nuxt/ui/composables/useFormField";
import {
	SelectContent,
	SelectItem,
	SelectItemIndicator,
	SelectItemText,
	SelectPortal,
	SelectRoot,
	SelectTrigger,
	SelectViewport,
} from "reka-ui";

/**
 * Mana's `Select` (`packages/svelte/src/lib/selection/Select.svelte`): its
 * field, placeholder, chevron and list of options, on Reka UI's select so the
 * keyboard, typeahead and screen readers work as in a native one. Single
 * choice only. `class` sizes the select; other attributes reach the trigger,
 * which needs an `aria-label` outside a field with a label.
 */
defineOptions({ inheritAttrs: false });

const value = defineModel<T>();

const {
	items,
	id,
	placeholder,
	required = false,
	disabled = false,
	fullWidth = true,
	maxOptionsVisible = 5,
	error = false,
} = defineProps<{
	items: readonly ManaSelectOption<T>[];
	/** Overrides the id the surrounding field hands down. */
	id?: string | undefined;
	placeholder?: string | undefined;
	required?: boolean | undefined;
	disabled?: boolean | undefined;
	fullWidth?: boolean | undefined;
	/** How many options show before the list scrolls. */
	maxOptionsVisible?: number | undefined;
	/** The error state, when the message is shown elsewhere. */
	error?: boolean | undefined;
}>();

const { ts } = useI18n();
const attrs = useAttrs();
const open = ref(false);
const triggerAttrs = computed(() => {
	const { class: _class, ...rest } = attrs;
	return rest;
});

const selected = computed(() => items.find((item) => item.value === value.value));

const field = useManaField();
// Inside a `UFormField` the trigger takes that field's id, name, help and
// error, and tells its form of each change, as `USelect` did.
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
</script>

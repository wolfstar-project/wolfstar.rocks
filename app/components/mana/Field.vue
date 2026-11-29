<template>
	<div
		class="mana-field-container"
		:data-layout="layout"
		:data-has-description="description ? 'true' : undefined"
		:data-disabled="disabled ? 'true' : undefined"
	>
		<ManaHiddenVisually v-if="label && hideLabel">
			<label :id="labelId" :for="controlId">{{ label }}</label>
		</ManaHiddenVisually>
		<div v-if="(label && !hideLabel) || description" class="mana-field-label-container">
			<ManaText
				v-if="label && !hideLabel"
				:id="labelId"
				as="label"
				:for="controlId"
				variant="body-md/medium"
				color="text-strong"
				class="mana-field-label"
			>
				{{ label }}
				<ManaText
					v-if="required"
					as="span"
					aria-hidden="true"
					variant="body-md/normal"
					color="text-feedback-critical"
				>
					*
				</ManaText>
			</ManaText>
			<ManaText
				:id="descriptionId"
				v-if="description"
				variant="body-sm/normal"
				color="text-subtle"
			>
				{{ description }}
			</ManaText>
		</div>
		<div class="mana-field-control">
			<slot v-bind="context"></slot>
			<div v-if="errorMessage || successMessage || helperText" class="mana-field-auxiliary">
				<ManaText
					v-if="errorMessage"
					:id="errorMessageId"
					role="alert"
					variant="body-xs/normal"
					color="text-feedback-critical"
					class="mana-field-status mana-field-status--error"
				>
					{{ errorMessage }}
				</ManaText>
				<ManaText
					v-else-if="successMessage"
					role="status"
					variant="body-xs/normal"
					color="text-feedback-positive"
					class="mana-field-status mana-field-status--success"
				>
					{{ successMessage }}
				</ManaText>
				<ManaText
					v-else
					:id="helperTextId"
					variant="body-xs/normal"
					color="text-subtle"
					class="mana-field-status mana-field-status--helper"
				>
					{{ helperText }}
				</ManaText>
			</div>
		</div>
	</div>
</template>

<script setup lang="ts">
import type { ManaFieldContext, ManaFieldProps } from "~/composables/useManaField";

/**
 * Mana's `Field`: the label, description and status message around one
 * control, with their ids handed to it through `provideManaField()` and the
 * default slot.
 */
const {
	id,
	label,
	hideLabel = false,
	required = false,
	disabled = false,
	description,
	helperText,
	errorMessage,
	successMessage,
	layout = "vertical",
} = defineProps<ManaFieldProps>();

const autoId = useId();
const controlId = computed(() => id ?? `mana-field-${autoId}`);
const labelId = computed(() => (label ? `${controlId.value}-label` : undefined));
const descriptionId = computed(() => (description ? `${controlId.value}-desc` : undefined));
const errorMessageId = computed(() => (errorMessage ? `${controlId.value}-err` : undefined));
const helperTextId = computed(() =>
	!errorMessage && !successMessage && helperText ? `${controlId.value}-help` : undefined,
);

const context = computed<ManaFieldContext>(() => ({
	controlId: controlId.value,
	labelId: labelId.value,
	describedById:
		[descriptionId.value, errorMessageId.value, helperTextId.value].filter(Boolean).join(" ") ||
		undefined,
	disabled,
	required,
	hasError: Boolean(errorMessage),
}));

provideManaField(context);
</script>

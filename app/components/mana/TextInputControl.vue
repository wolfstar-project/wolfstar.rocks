<template>
	<ManaInputField
		:full-width="fullWidth"
		:read-only="readonly"
		:disabled="disabled"
		:has-error="hasError"
	>
		<div
			data-mana-component="text-input"
			:data-size="size"
			:data-has-leading="$slots.leading ? 'true' : undefined"
			:data-has-trailing="$slots.trailing || clearable ? 'true' : undefined"
		>
			<span v-if="$slots.leading" class="mana-text-input-icon"
				><slot name="leading"></slot
			></span>
			<input
				:id="field?.controlId"
				ref="input"
				v-model="value"
				v-bind="$attrs"
				:type="type"
				:readonly="readonly"
				:disabled="disabled"
				:required="field?.required"
				:aria-invalid="hasError || undefined"
				:aria-describedby="field?.describedById"
				class="mana-text-input-native"
			/>
			<button
				v-if="clearable && value.length > 0 && !disabled && !readonly"
				type="button"
				class="mana-text-input-icon mana-text-input-clear"
				:aria-label="ts('components.mana.clear')"
				@click="clear"
			>
				<Icon name="ph:x-circle-fill" size="16px" aria-hidden="true" />
			</button>
			<span v-if="$slots.trailing" class="mana-text-input-icon"
				><slot name="trailing"></slot
			></span>
		</div>
	</ManaInputField>
</template>

<script setup lang="ts">
/** The input itself, inside its frame: `ManaTextInput` adds a field around it when it has a label. */
defineOptions({ inheritAttrs: false });

const value = defineModel<string>({ default: "" });

const {
	type = "text",
	size = "md",
	fullWidth = true,
	readonly = false,
	disabled = false,
	clearable = false,
	error = false,
} = defineProps<{
	type?: "text" | "email" | "password" | "search" | "url" | "tel" | "number";
	size?: "sm" | "md" | "lg";
	fullWidth?: boolean;
	readonly?: boolean;
	disabled?: boolean;
	clearable?: boolean;
	/** The error state, when the message is shown elsewhere. */
	error?: boolean;
}>();

const { ts } = useI18n();
const field = useManaField();
const input = useTemplateRef("input");
const hasError = computed(() => error || Boolean(field?.value.hasError));

function clear() {
	value.value = "";
	input.value?.focus();
}
</script>

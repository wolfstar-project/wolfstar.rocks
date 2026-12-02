<template>
	<component
		:is="isLink ? NuxtLink : 'button'"
		:to="isLink ? to : undefined"
		:type="isLink ? undefined : type"
		:disabled="isLink ? undefined : isDisabled"
		data-mana-component="button"
		:data-variant="variant"
		:data-size="size"
		:data-has-text="hasText ? 'true' : undefined"
		:data-full-width="fullWidth ? 'true' : undefined"
		:data-rounded="rounded ? 'true' : undefined"
		:aria-busy="loading ? 'true' : undefined"
	>
		<span class="mana-button-children-wrapper">
			<span class="mana-button-children">
				<span
					v-if="icon && iconPosition === 'start'"
					class="mana-button-icon"
					aria-hidden="true"
				>
					<Icon :name="icon" :size="iconSize" />
				</span>
				<span
					v-if="hasText"
					:class="manaTextClass(textVariant)"
					:data-text-variant="textVariant"
				>
					<slot>{{ text }}</slot>
				</span>
				<span
					v-if="icon && iconPosition === 'end'"
					class="mana-button-icon"
					aria-hidden="true"
				>
					<Icon :name="icon" :size="iconSize" />
				</span>
			</span>
			<span v-if="loading" class="mana-button-spinner-wrapper" aria-hidden="true">
				<ManaSpinner type="pulsingEllipsis" />
			</span>
		</span>
	</component>
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";
import type { ManaTextVariant } from "~/utils/mana";
import { NuxtLink } from "#components";

type ManaButtonVariant =
	| "primary"
	| "secondary"
	| "critical-primary"
	| "critical-secondary"
	| "active"
	| "overlay-primary"
	| "overlay-secondary"
	| "icon-only";

/**
 * Mana's `Button`. With `to` and not disabled it is a link; otherwise a
 * `<button>`. An `icon-only` button carries no visible text, so give it an
 * `aria-label`.
 */
const {
	variant = "primary",
	size = "md",
	text,
	type = "button",
	to,
	disabled = false,
	loading = false,
	fullWidth = false,
	rounded = false,
	icon,
	iconPosition = "start",
} = defineProps<{
	variant?: ManaButtonVariant;
	size?: "xs" | "sm" | "md";
	text?: string;
	type?: "button" | "submit" | "reset";
	to?: RouteLocationRaw;
	disabled?: boolean;
	loading?: boolean;
	fullWidth?: boolean;
	rounded?: boolean;
	/** An Iconify name, such as `ph:gear`. */
	icon?: string;
	iconPosition?: "start" | "end";
}>();

const slots = useSlots();

const isDisabled = computed(() => disabled || loading);
const isLink = computed(() => to !== undefined && !isDisabled.value);
const hasText = computed(() => variant !== "icon-only" && Boolean(text || slots.default));
const textVariant = computed<ManaTextVariant>(() =>
	size === "xs" ? "body-xs/medium" : "body-sm/medium",
);
const iconSize = computed(() => (size === "xs" ? "12px" : "16px"));
</script>

<style scoped>
/* The icon is inline inside its wrapper, so the wrapper's line box (taller than
   the 16px icon) leaves it riding above the text. A flex box is as tall as the icon. */
.mana-button-icon {
	display: flex;
}
</style>

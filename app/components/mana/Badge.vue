<template>
	<span
		:data-variant="variant"
		data-text-variant="body-xs/semibold"
		class="mana-badge mana-text-body-xs-semibold"
		:class="`mana-badge--${variant}`"
	>
		<span class="mana-badge-label"><slot></slot></span>
	</span>
</template>

<script setup lang="ts">
/**
 * Mana's `Badge` (`packages/svelte/src/lib/primitives/Badge.svelte`): a short
 * uppercase label, such as the NEW or BETA beside a sidebar entry.
 */
const { variant = "secondary" } = defineProps<{
	variant?: "secondary" | "primary" | "expressive" | "critical" | "warning" | "success";
}>();
</script>

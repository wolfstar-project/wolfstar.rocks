<template>
	<div
		class="mana-scroller"
		:data-orientation="orientation"
		:data-variant="variant"
		:data-fade="fade ? '' : undefined"
	>
		<slot></slot>
	</div>
</template>

<script setup lang="ts">
/**
 * Mana's `Scroller`: a native scroll container with Discord's scrollbars.
 * `thin` is the lists' slim bar, `auto` the chat's wide one, `none` hides it
 * (the server rail), and `fade` shows the bar only on hover or focus.
 */
const {
	orientation = "vertical",
	variant = "thin",
	fade = false,
} = defineProps<{
	orientation?: "vertical" | "horizontal";
	variant?: "thin" | "auto" | "none";
	fade?: boolean;
}>();
</script>

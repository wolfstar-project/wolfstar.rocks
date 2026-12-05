<template>
	<header class="mana-app-topbar" :data-center-align="centerAlign">
		<div class="mana-app-topbar-leading"><slot name="leading"></slot><slot></slot></div>
		<div v-if="$slots.center" class="mana-app-topbar-center"><slot name="center"></slot></div>
		<div class="mana-app-topbar-trailing"><slot name="trailing"></slot></div>
	</header>
</template>

<script setup lang="ts">
/** Mana's `AppTopBar` block (`packages/svelte/src/lib/blocks/AppTopBar.svelte`). */
const { centerAlign = "start" } = defineProps<{ centerAlign?: "start" | "center" }>();
</script>

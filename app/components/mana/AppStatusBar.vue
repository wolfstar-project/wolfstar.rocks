<template>
	<footer class="mana-app-statusbar">
		<div class="mana-app-statusbar-leading"><slot name="leading"></slot><slot></slot></div>
		<div v-if="$slots.trailing" class="mana-app-statusbar-trailing">
			<slot name="trailing"></slot>
		</div>
	</footer>
</template>

<script setup lang="ts">
/** Mana's `AppStatusBar` block (`packages/svelte/src/lib/blocks/AppStatusBar.svelte`). */
</script>

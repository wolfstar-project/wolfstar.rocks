<template>
	<UIcon
		v-if="kind === 'channel'"
		name="ic:round-tag"
		class="size-4 shrink-0 text-muted"
		aria-hidden="true"
	/>
	<!-- Discord's role icon, drawn in the role's colour (the default grey without one). -->
	<UIcon
		v-else-if="kind === 'role'"
		name="discord:role"
		class="size-4 shrink-0"
		:class="{ 'text-muted': !color }"
		:style="color ? { color } : undefined"
		aria-hidden="true"
	/>
</template>

<script setup lang="ts">
import type { SelectKind } from "./Base.vue";

/** The mark in front of an option: `#` for a channel, Discord's role icon in the role's colour for a role. */
const { kind, color } = defineProps<{
	kind: SelectKind;
	color?: string;
}>();
</script>

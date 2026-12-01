<template>
	<UIcon
		v-if="kind === 'channel'"
		name="ic:round-tag"
		class="size-4 shrink-0 text-muted"
		aria-hidden="true"
	/>
	<!-- As wide as a channel's #, so the labels of a list start at one edge. -->
	<span
		v-else-if="kind === 'role'"
		class="flex size-4 shrink-0 items-center justify-center"
		aria-hidden="true"
	>
		<span
			class="size-2 rounded-full"
			:class="{ 'bg-(--ink-300)': !color }"
			:style="color ? { backgroundColor: color } : undefined"
		></span>
	</span>
</template>

<script setup lang="ts">
import type { SelectKind } from "./Base.vue";

/** The mark in front of an option: `#` for a channel, the role's colour for a role. */
const { kind, color } = defineProps<{
	kind: SelectKind;
	color?: string;
}>();
</script>

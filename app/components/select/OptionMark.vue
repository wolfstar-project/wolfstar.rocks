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
	<img
		v-else-if="kind === 'member' && avatar"
		:src="avatar"
		alt=""
		:width="compact ? 16 : 24"
		:height="compact ? 16 : 24"
		class="shrink-0 rounded-full object-cover"
		:class="compact ? 'size-4' : 'size-6'"
	/>
	<UIcon
		v-else-if="kind === 'member'"
		name="ic:round-person-off"
		class="shrink-0 text-muted"
		:class="compact ? 'size-4' : 'size-6 p-0.5'"
		aria-hidden="true"
	/>
</template>

<script setup lang="ts">
import type { SelectKind } from "./Base.vue";

/**
 * The mark in front of an option: `#` for a channel, the role's colour for a
 * role, the picture of a member (the mark of one who left, with none).
 */
const {
	kind,
	color,
	avatar,
	compact = false,
} = defineProps<{
	kind: SelectKind;
	color?: string;
	avatar?: string;
	/** Smaller, for a chip. */
	compact?: boolean;
}>();
</script>

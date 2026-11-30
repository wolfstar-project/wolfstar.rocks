<template>
	<span
		data-mana-component="avatar"
		data-shape="circle"
		:role="alt ? 'img' : undefined"
		:aria-label="alt"
		:style="{ '--mana-avatar-size': `${px}px` }"
	>
		<img class="mana-avatar-img" :src="src" alt="" />
	</span>
</template>

<script setup lang="ts">
const SIZE_PX = { xs: 20, sm: 24, md: 32, lg: 40, xl: 64 } as const;

/** Mana's `Avatar`, a round picture. Without `alt` it is decoration. */
const {
	src,
	alt,
	size = "md",
} = defineProps<{
	src: string;
	alt?: string;
	size?: keyof typeof SIZE_PX | number;
}>();

const px = computed(() => (typeof size === "number" ? size : SIZE_PX[size]));
</script>

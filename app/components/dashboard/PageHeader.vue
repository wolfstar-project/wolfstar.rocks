<template>
	<!-- Wraps on the width of the page, not of the screen: beside the sidebar a tablet's page is narrow, and the description would be squeezed into a column of its own. -->
	<header class="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
		<div class="min-w-0 flex-[1_1_20rem]">
			<h2 class="text-xl font-bold tracking-[0.01em]">{{ title }}</h2>
			<p v-if="description" class="mt-1 text-[0.8125rem] leading-normal text-muted">
				{{ description }}
			</p>
		</div>
		<div v-if="$slots.default" class="flex shrink-0 flex-wrap items-center gap-2">
			<slot></slot>
		</div>
	</header>
</template>

<script setup lang="ts">
defineProps<{
	title: string;
	description?: string;
}>();
</script>

<template>
	<div
		:class="
			cn('home-section-header', align === 'center' ? 'text-center' : 'text-left', className)
		"
	>
		<h2
			:id="headingId"
			class="text-4xl leading-[1.1] font-bold tracking-(--home-ls-tight) text-base-content"
		>
			{{ title }}
		</h2>
		<p
			v-if="description"
			:class="
				cn(
					'mt-4 text-base leading-relaxed text-base-content/65',
					align === 'center' ? 'mx-auto max-w-140' : 'max-w-prose',
				)
			"
		>
			{{ description }}
		</p>
	</div>
</template>

<script setup lang="ts">
import { cn } from "cnfast";
const {
	align = "start",
	class: className,
	description,
	headingId,
	title,
} = defineProps<{
	align?: "center" | "start";
	class?: string;
	description?: string;
	headingId?: string;
	title: string;
}>();
</script>

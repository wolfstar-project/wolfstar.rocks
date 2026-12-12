<template>
	<button
		v-if="open"
		v-bind="$attrs"
		type="button"
		class="zoomable-image"
		:aria-label="
			image.alt
				? ts('dashboard.dm.zoom_named', { name: image.alt })
				: ts('dashboard.dm.zoom_image')
		"
		@click="open(image)"
	>
		<slot></slot>
	</button>
	<slot v-else></slot>
</template>

<script setup lang="ts">
import type { ViewableImage } from "~/composables/useImageViewer";

/**
 * A picture of a post that opens at full size when it is selected, as a
 * button a keyboard and a screen reader can reach. Where no viewer is
 * provided, the picture is left as it is.
 */
defineOptions({ inheritAttrs: false });

const { image } = defineProps<{ image: ViewableImage }>();

const { ts } = useI18n();
const open = useImageViewer();
</script>

<style scoped>
@reference "@/assets/css/main.css";

.zoomable-image {
	@apply block cursor-zoom-in rounded-[inherit] p-0;
	background: none;
	border: 0;
}

.zoomable-image:focus-visible {
	outline: 2px solid var(--newt-text-link);
	outline-offset: 2px;
}
</style>

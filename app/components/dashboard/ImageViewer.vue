<template>
	<DialogRoot :open="image !== null" @update:open="onOpenChange">
		<DialogPortal>
			<DialogOverlay class="fixed inset-0 z-100 bg-black/85" />
			<DialogContent class="image-viewer" :aria-describedby="undefined" @click.self="close">
				<DialogTitle class="sr-only">
					{{ shown?.alt || ts("dashboard.dm.zoom_title") }}
				</DialogTitle>
				<DialogClose
					class="image-viewer-close"
					:aria-label="ts('dashboard.dm.zoom_close')"
					:title="ts('dashboard.dm.zoom_close')"
				>
					<Icon name="ic:round-close" :size="22" aria-hidden="true" />
				</DialogClose>
				<img
					v-if="shown"
					:src="shown.src"
					:alt="shown.alt ?? ''"
					class="image-viewer-picture"
					@click="close"
				/>
			</DialogContent>
		</DialogPortal>
	</DialogRoot>
</template>

<script setup lang="ts">
import type { ViewableImage } from "~/composables/useImageViewer";
import {
	DialogClose,
	DialogContent,
	DialogOverlay,
	DialogPortal,
	DialogRoot,
	DialogTitle,
} from "reka-ui";

/**
 * A post's picture at full size, over the whole screen. Selecting the
 * picture's surroundings, the close button or Escape closes it, and focus
 * goes back to the picture that opened it (Reka's dialog).
 */
const image = defineModel<ViewableImage | null>({ required: true });

const { ts } = useI18n();

// The picture stays on screen while the overlay fades, not blank.
const shown = ref(image.value);
watch(image, (next) => {
	if (next) {
		shown.value = next;
	}
});

function close() {
	image.value = null;
}

function onOpenChange(open: boolean) {
	if (!open) {
		close();
	}
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.image-viewer {
	@apply fixed inset-0 z-100 flex items-center justify-center p-3 outline-none sm:p-6;
}

/* Whatever the picture's size, all of it fits the screen, at its own ratio. */
.image-viewer-picture {
	@apply block max-h-full max-w-full rounded-md object-contain;
	cursor: zoom-out;
}

.image-viewer-close {
	@apply absolute inset-e-3 top-3 z-1 inline-flex size-10 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80 sm:inset-e-5 sm:top-5;
}

.image-viewer-close:focus-visible {
	outline: 2px solid var(--newt-text-link);
	outline-offset: 2px;
}
</style>

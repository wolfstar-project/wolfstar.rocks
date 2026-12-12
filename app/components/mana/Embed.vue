<template>
	<article
		class="embedFull_XyW1ZT embed_XyW1ZT markup_ku1OHH"
		:style="color ? { borderInlineStartColor: color } : undefined"
	>
		<div class="gridContainer_XyW1ZT">
			<div class="grid_XyW1ZT">
				<div v-if="title" class="embedTitle_XyW1ZT embedMargin_XyW1ZT">
					<a
						v-if="url"
						class="embedTitleLink_XyW1ZT embedLink_XyW1ZT embedTitle_XyW1ZT"
						:href="url"
						target="_blank"
						rel="noreferrer noopener"
						>{{ title }}</a
					>
					<template v-else>{{ title }}</template>
				</div>
				<div
					v-if="$slots.default"
					class="embedDescription_XyW1ZT body-sm/normal_RAOoio embedMargin_XyW1ZT"
				>
					<slot></slot>
				</div>
				<div v-if="image" class="embedMedia_XyW1ZT embedImage_XyW1ZT">
					<DashboardZoomableImage
						:image="{ src: image.url, alt: image.alt }"
						class="mana-embed-zoom"
					>
						<img
							:src="image.url"
							:width="image.width"
							:height="image.height"
							:alt="image.alt ?? ''"
							loading="lazy"
							class="mana-embed-image"
						/>
					</DashboardZoomableImage>
				</div>
			</div>
		</div>
	</article>
</template>

<script setup lang="ts">
/**
 * Mana's `Embed`, for a rich embed with a title, a description and an image.
 * The description goes in the default slot, so the app's own markdown draws
 * it: Mana's `Markdown` fetches Discord's parser from Discord at run time.
 */
const { title, url, color, image } = defineProps<{
	title?: string;
	url?: string;
	/** The accent of the start edge, as CSS. */
	color?: string;
	image?: { url: string; width?: number; height?: number; alt?: string };
}>();
</script>

<style scoped>
/* Discord caps an embed's image at 400 by 300 and keeps its ratio. */
.mana-embed-zoom {
	width: fit-content;
	max-width: min(100%, 400px);
}

.mana-embed-image {
	display: block;
	width: auto;
	max-width: min(100%, 400px);
	height: auto;
	max-height: 300px;
	border-radius: 4px;
}
</style>

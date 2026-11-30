<template>
	<header class="mana-header-bar">
		<div class="mana-header-bar-leading">
			<span v-if="icon || $slots.leading" class="mana-header-bar-icon" aria-hidden="true">
				<slot name="leading"><UIcon :name="icon!" class="size-5" /></slot>
			</span>
			<slot name="title">
				<ManaText
					:as="titleAs"
					variant="heading-sm/semibold"
					color="text-strong"
					class="mana-header-bar-title"
				>
					{{ title }}
				</ManaText>
			</slot>
			<slot name="badge"></slot>
			<template v-if="topic">
				<span class="mana-header-bar-divider" aria-hidden="true"></span>
				<span class="mana-header-bar-topic">
					<ManaText as="span" variant="body-sm/normal" color="currentColor">
						{{ topic }}
					</ManaText>
				</span>
			</template>
		</div>
		<div v-if="$slots.trailing" class="mana-header-bar-trailing">
			<slot name="trailing"></slot>
		</div>
	</header>
</template>

<script setup lang="ts">
/**
 * Mana's `HeaderBar` block (`packages/svelte/src/lib/blocks/HeaderBar.svelte`):
 * the surface's title, a divider and its topic, with actions at the end. The
 * actions are the `trailing` slot rather than a list, so a page passes its own
 * buttons; `title` slot lets a page focus or decorate its heading.
 */
const { titleAs = "h1" } = defineProps<{
	title?: string;
	topic?: string;
	/** An Iconify name drawn before the title. */
	icon?: string;
	titleAs?: string;
}>();
</script>

<template>
	<ManaButton
		:to="link.url"
		target="_blank"
		rel="noopener noreferrer"
		variant="secondary"
		size="sm"
		icon="ic:round-open-in-new"
		icon-position="end"
		:text="link.label"
	/>
</template>

<script setup lang="ts">
import type { AnnouncementLink } from "#shared/types/announcement";

/** A post's link button, which opens its page in a new tab as Discord's does. */
const { link } = defineProps<{ link: AnnouncementLink }>();
</script>

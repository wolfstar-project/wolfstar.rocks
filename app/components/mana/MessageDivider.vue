<template>
	<div role="separator" class="divider_4TfzT5" :class="label && 'hasContent_4TfzT5'">
		<span v-if="label" class="content_4TfzT5">{{ label }}</span>
	</div>
</template>

<script setup lang="ts">
/** Mana's `MessageDivider`: the line between two days of messages, with its date. */
const { label } = defineProps<{ label?: string }>();
</script>

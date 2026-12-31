<template>
	<div>
		<UButton
			icon="lucide:message-square"
			color="primary"
			variant="soft"
			size="lg"
			class="rounded-full"
			:aria-label="ts('feedback.send')"
			@click="open"
		/>
		<!-- Mounted the first time it is asked for: it brings the form and all of Mana's
		     styles, which a visitor who never opens it should not download. -->
		<LazyFeedbackModal v-if="isRequested" v-model:open="isOpen" />
	</div>
</template>

<script setup lang="ts">
const { ts } = useI18n();
const isOpen = ref(false);
const isRequested = ref(false);

function open() {
	isRequested.value = true;
	isOpen.value = true;
}
</script>

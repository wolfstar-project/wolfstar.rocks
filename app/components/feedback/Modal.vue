<template>
	<ManaModal v-model:open="open" :subtitle="ts('feedback.description')">
		<template #title>
			<span class="feedback-title">
				<span class="feedback-title-icon" aria-hidden="true">
					<Icon name="ph:chat-circle-text-fill" size="20" />
				</span>
				{{ ts("feedback.title") }}
			</span>
		</template>

		<FeedbackForm :id="formId" v-model:submitting="isSubmitting" @sent="open = false" />

		<template #footer>
			<div class="flex w-full justify-end gap-2.5">
				<ManaButton variant="secondary" :disabled="isSubmitting" @click="open = false">
					{{ ts("common.cancel") }}
				</ManaButton>
				<ManaButton type="submit" :form="formId" variant="primary" :loading="isSubmitting">
					{{ ts("feedback.submit") }}
				</ManaButton>
			</div>
		</template>
	</ManaModal>
</template>

<script setup lang="ts">
// The dialog opens on marketing pages too, where no Mana styles load.
import "~/assets/css/mana.css";

const open = defineModel<boolean>("open", { default: false });
const { ts } = useI18n();
const formId = useId();
const isSubmitting = ref(false);
</script>

<style scoped>
.feedback-title {
	display: inline-flex;
	align-items: center;
	gap: 0.75rem;
}

.feedback-title-icon {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 2rem;
	height: 2rem;
	border-radius: 9999px;
	color: var(--text-brand, var(--color-primary));
	background: color-mix(in oklab, var(--text-brand, var(--color-primary)) 18%, transparent);
}
</style>

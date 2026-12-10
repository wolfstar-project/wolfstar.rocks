<template>
	<div class="case-action-error" role="alert">
		<p class="font-semibold">{{ ts(CASE_ACTION_ERROR_KEY[code]) }}</p>
		<ul v-if="errors.length > 0" class="mt-1 list-disc pl-5">
			<li v-for="line in errors" :key="line">{{ line }}</li>
		</ul>
	</div>
</template>

<script setup lang="ts">
import type { CaseActionErrorCode } from "~/composables/useModerationCaseActions";

defineProps<{
	code: CaseActionErrorCode;
	/** What the bot refused in the body, one line each. */
	errors: string[];
}>();

const { ts } = useI18n();
</script>

<style scoped>
@reference "@/assets/css/main.css";

.case-action-error {
	@apply rounded-[6px] border border-error/40 bg-error/10 px-3 py-2 text-sm text-error;
}
</style>

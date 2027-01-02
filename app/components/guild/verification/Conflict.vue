<template>
	<section class="console-card flex flex-wrap items-center gap-3.5" role="alert">
		<UIcon name="ic:round-sync-problem" class="size-6 shrink-0 text-error" aria-hidden="true" />
		<div class="min-w-48 flex-1">
			<p class="text-sm font-semibold text-highlighted">
				{{ ts("guild_settings.verification_stages.conflict.title") }}
			</p>
			<p class="text-[0.8125rem] leading-normal text-muted">
				{{ ts("guild_settings.verification_stages.conflict.body") }}
			</p>
		</div>
		<ManaButton variant="secondary" :loading="reloading" @click="reload">
			{{ ts("guild_settings.verification_stages.conflict.reload") }}
		</ManaButton>
	</section>
</template>

<script setup lang="ts">
import type { VerificationStagesModule } from "~/composables/useVerificationStages";
/**
 * Shown when a write was refused because the verification changed since the
 * page read it: what happened, that the change was not saved, and the way on.
 */
const { stagesModule } = defineProps<{
	stagesModule: Pick<VerificationStagesModule, "reload">;
}>();

const { ts } = useI18n();

const reloading = ref(false);

async function reload() {
	reloading.value = true;
	await stagesModule.reload();
	reloading.value = false;
}
</script>

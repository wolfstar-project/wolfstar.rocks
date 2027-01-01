<template>
	<section class="console-card" :aria-labelledby="headingId">
		<h3 :id="headingId" class="flex items-center gap-2 text-[1.0625rem] font-semibold">
			<UIcon
				name="ic:round-warning-amber"
				class="size-5 shrink-0 text-warning"
				aria-hidden="true"
			/>
			{{ ts("guild_settings.verification_stages.blockers.title") }}
		</h3>
		<ul class="mt-3 flex flex-col gap-3">
			<li v-for="line in lines" :key="line.title">
				<p class="text-sm font-semibold text-highlighted">{{ line.title }}</p>
				<p class="text-[0.8125rem] leading-normal text-muted">{{ line.fix }}</p>
			</li>
		</ul>
	</section>
</template>

<script setup lang="ts">
import type { VerificationStagesState } from "#shared/utils/verification-stages";
/**
 * What keeps the verification from working: one line per blocker, what it
 * stops and what the administrator does about it.
 */
const { state } = defineProps<{
	state: Pick<VerificationStagesState, "blockers" | "stages">;
}>();

const { ts } = useI18n();
const text = useVerificationStageText();
const names = useVerificationNames();

const headingId = useId();

const lines = computed(() =>
	state.blockers.map((blocker) => verificationBlockerLine(blocker, state.stages, text, names)),
);
</script>

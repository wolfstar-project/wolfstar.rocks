<template>
	<section class="console-card" :aria-labelledby="headingId">
		<h3 :id="headingId" class="text-[1.0625rem] font-semibold">
			{{ ts("guild_settings.verification_stages.message.title") }}
		</h3>
		<p class="mt-1.5 text-[0.8125rem] leading-normal text-muted">
			{{
				channelId === null
					? ts("guild_settings.verification_stages.message.missing")
					: ts("guild_settings.verification_stages.message.posted", {
							channel: verificationChannelName(channelId, text, names),
						})
			}}
		</p>
		<form class="mt-3 flex flex-wrap items-end gap-2" novalidate @submit.prevent="post">
			<SelectChannel
				v-model="draft"
				class="min-w-48 flex-1"
				layout="field"
				:guild="guildData"
				:label="ts('guild_settings.verification_stages.message.channel')"
				:empty-label="ts('guild_settings.verification_stages.message.pick')"
				:disabled="posting || locked"
			/>
			<ManaButton
				variant="secondary"
				type="submit"
				:loading="posting"
				:disabled="locked || draft === null"
			>
				{{
					channelId === null
						? ts("guild_settings.verification_stages.message.post")
						: ts("guild_settings.verification_stages.message.move")
				}}
			</ManaButton>
		</form>
		<p v-if="refusal" class="mt-2 text-[0.8125rem] leading-normal text-error" role="alert">
			{{ refusal }}
		</p>
	</section>
</template>

<script setup lang="ts">
import type { VerificationStagesModule } from "~/composables/useVerificationStages";
/**
 * The verification message: the one members press to start a stage. The
 * dashboard posts it in the channel picked here, or moves it there: it posts
 * the new message, then deletes the old one. A channel WolfStar cannot post in
 * is refused with the permissions it lacks, and nothing is posted.
 */
const { channelId, stagesModule } = defineProps<{
	/** The channel of the posted message; `null` when none is posted. */
	channelId: string | null;
	stagesModule: Pick<VerificationStagesModule, "conflict" | "publishMessage">;
}>();

const { ts } = useI18n();
const text = useVerificationStageText();
const names = useVerificationNames();
const toast = useToast();
const { guildData } = useGuildData();

const headingId = useId();

const draft = ref<string | null>(channelId);
const posting = ref(false);
const refusal = ref<string | null>(null);
const locked = computed(() => stagesModule.conflict.value);

// A reload, or the bot's panel, may bring another message: the picker follows it.
watch(
	() => channelId,
	(posted) => {
		draft.value = posted;
		refusal.value = null;
	},
);

async function post() {
	const picked = draft.value;
	if (picked === null) return;

	const wasPosted = channelId !== null;
	posting.value = true;
	refusal.value = null;
	const result = await stagesModule.publishMessage(picked);
	posting.value = false;

	if (result.ok) {
		toast.add({
			color: "success",
			description: ts("guild_settings.verification_stages.message.posted_description", {
				channel: verificationChannelName(picked, text, names),
			}),
			icon: "heroicons:check-circle",
			title: wasPosted
				? ts("guild_settings.verification_stages.message.moved_title")
				: ts("guild_settings.verification_stages.message.posted_title"),
		});
		return;
	}

	// A conflict is said by the section's banner, which offers to reload.
	if (result.error.code === "conflict") return;
	refusal.value = verificationStageWriteErrorMessage(
		result.error,
		{ messageChannelId: picked },
		text,
		names,
	);
}
</script>

<template>
	<ManaModal
		size="lg"
		v-model:open="open"
		:title="title"
		:subtitle="ts('guild_settings.verification_stages.editor.description')"
		:dismissable="!saving"
	>
		<template #default>
			<form :id="formId" class="flex flex-col gap-4.5" novalidate @submit.prevent="submit">
				<div class="flex items-end gap-3">
					<UFormField
						class="min-w-0 flex-auto"
						:label="ts('guild_settings.verification_stages.editor.name')"
						required
					>
						<ManaTextInput
							v-model="draft.name"
							:maxlength="VerificationStageLimits.stageName"
							:placeholder="
								ts('guild_settings.verification_stages.editor.name_placeholder')
							"
							autocomplete="off"
						/>
					</UFormField>
					<div class="flex shrink-0 flex-col items-center gap-1.5 pb-1">
						<span :id="enabledId" class="text-xs font-semibold text-muted">
							{{ ts("guild_settings.verification_stages.editor.enabled") }}
						</span>
						<ManaSwitch v-model="draft.enabled" :aria-labelledby="enabledId" />
					</div>
				</div>

				<ManaRadioGroup
					v-model="draft.audience"
					variant="card"
					orientation="horizontal"
					:legend="ts('guild_settings.verification_stages.editor.audience')"
					:items="audienceItems"
					items-class="ob-cards"
				/>

				<ManaRadioGroup
					v-model="draft.trigger"
					variant="card"
					orientation="horizontal"
					:legend="ts('guild_settings.verification_stages.editor.trigger')"
					:items="triggerItems"
					items-class="ob-cards"
				/>

				<ManaRadioGroup
					v-model="draft.challenge"
					variant="card"
					orientation="horizontal"
					:legend="ts('guild_settings.verification_stages.editor.challenge')"
					:items="challengeItems"
					items-class="ob-cards"
				/>

				<template v-if="draft.challenge === 'Question'">
					<UFormField
						:label="ts('guild_settings.verification_stages.editor.question')"
						required
					>
						<ManaTextInput
							v-model="draft.question"
							:maxlength="VerificationStageLimits.question"
							:placeholder="
								ts('guild_settings.verification_stages.editor.question_placeholder')
							"
							autocomplete="off"
						/>
					</UFormField>

					<fieldset>
						<legend class="text-sm font-medium">
							{{ ts("guild_settings.verification_stages.editor.answers") }}
						</legend>
						<p class="mb-1.5 text-xs text-muted">
							{{ ts("guild_settings.verification_stages.editor.answers_help") }}
						</p>
						<ul class="flex flex-col gap-1.5">
							<li
								v-for="(_, index) in draft.answers"
								:key="index"
								class="flex items-center gap-1.5"
							>
								<ManaTextInput
									v-model="draft.answers[index]"
									:maxlength="VerificationStageLimits.answer"
									:placeholder="
										ts(
											'guild_settings.verification_stages.editor.answer_placeholder',
										)
									"
									:aria-label="
										ts(
											'guild_settings.verification_stages.editor.answer_aria',
											{
												number: index + 1,
											},
										)
									"
									autocomplete="off"
									class="min-w-0 flex-auto"
								/>
								<ManaButton
									variant="icon-only"
									:disabled="draft.answers.length === 1"
									:aria-label="
										ts(
											'guild_settings.verification_stages.editor.remove_answer_aria',
											{
												number: index + 1,
											},
										)
									"
									@click="draft = removeVerificationAnswer(draft, index)"
									icon="ic:round-close"
								/>
							</li>
						</ul>
						<ManaButton
							variant="secondary"
							v-if="draft.answers.length < VerificationStageLimits.answers"
							class="mt-2"
							size="sm"
							@click="draft = addVerificationAnswer(draft)"
							icon="ic:round-add"
						>
							{{ ts("guild_settings.verification_stages.editor.add_answer") }}
						</ManaButton>
					</fieldset>
				</template>

				<div class="grid grid-cols-1 gap-4.5 sm:grid-cols-2">
					<UFormField
						:label="ts('guild_settings.verification_stages.editor.attempts')"
						:help="ts('guild_settings.verification_stages.editor.attempts_help')"
					>
						<ManaNumberInput
							v-model="draft.maxAttempts"
							:min="VerificationAttempts.minimum"
							:max="VerificationAttempts.maximum"
							:step="1"
							class="w-full"
						/>
					</UFormField>
					<UFormField
						:label="ts('guild_settings.verification_stages.editor.time_limit')"
						:help="ts('guild_settings.verification_stages.editor.time_limit_help')"
					>
						<GuildAutomodDurationInput
							v-model="draft.timeLimit"
							:label="ts('guild_settings.verification_stages.editor.time_limit')"
						/>
					</UFormField>
				</div>

				<SelectRole
					v-model="draft.roleId"
					class="w-full"
					layout="field"
					:guild="guild"
					:label="ts('guild_settings.verification_stages.editor.role')"
					:tooltip-title="ts('guild_settings.verification_stages.editor.role_help')"
					:empty-label="ts('guild_settings.verification_stages.editor.pick_role')"
				/>

				<ManaRadioGroup
					v-model="draft.failureAction"
					variant="card"
					orientation="horizontal"
					:legend="ts('guild_settings.verification_stages.editor.failure')"
					:items="failureItems"
					items-class="ob-cards"
				/>

				<UFormField
					v-if="draft.failureAction === 'Timeout'"
					:label="ts('guild_settings.verification_stages.editor.failure_timeout_length')"
				>
					<GuildAutomodDurationInput
						v-model="draft.failureTimeout"
						:label="
							ts('guild_settings.verification_stages.editor.failure_timeout_length')
						"
					/>
				</UFormField>

				<div
					v-if="shownProblem"
					ref="problemRef"
					class="ob-note"
					role="alert"
					tabindex="-1"
				>
					<UIcon
						name="ic:round-error"
						class="mt-0.5 size-4 shrink-0"
						aria-hidden="true"
					/>
					<span>{{ shownProblem }}</span>
				</div>
			</form>
		</template>

		<template #footer>
			<div class="flex w-full items-center gap-2">
				<ManaButton
					variant="critical-secondary"
					v-if="stage"
					:disabled="saving || locked"
					@click="emit('delete')"
				>
					{{ ts("guild_settings.verification_stages.editor.delete") }}
				</ManaButton>
				<span class="grow"></span>
				<ManaButton variant="secondary" :disabled="saving" @click="open = false">
					{{ ts("guild_settings.verification_stages.editor.cancel") }}
				</ManaButton>
				<ManaButton
					variant="primary"
					type="submit"
					:form="formId"
					:loading="saving"
					:disabled="locked"
				>
					{{
						stage
							? ts("guild_settings.verification_stages.editor.save")
							: ts("guild_settings.verification_stages.editor.create")
					}}
				</ManaButton>
			</div>
		</template>
	</ManaModal>
</template>

<script setup lang="ts">
import type {
	VerificationChallenge,
	VerificationStage,
	VerificationStageInput,
} from "#shared/utils/verification-stages";
import type { DeepReadonly } from "@sapphire/utilities";
import {
	VerificationAttempts,
	VerificationChallenges,
	VerificationStageLimits,
	parseVerificationStage,
} from "#shared/utils/verification-stages";

const open = defineModel<boolean>("open", { required: true });

const {
	stage = null,
	guild,
	saving = false,
	locked = false,
	errorMessage = null,
	captchaAvailable = false,
	trustTaken = false,
} = defineProps<{
	/** The stage to edit, or `null` to create one. */
	stage?: VerificationStage | null;
	/** `undefined` while the guild has not loaded: the picker is then empty. */
	guild:
		| DeepReadonly<ValuesType<NonNullable<TransformedLoginData["transformedGuilds"]>>>
		| undefined;
	saving?: boolean;
	/** Whether a write would be refused whatever it is: the page must reload first. */
	locked?: boolean;
	/** Why the server refused the last save, if it did. */
	errorMessage?: string | null;
	/** Whether the site checks a captcha, so the `Captcha` challenge can be picked. */
	captchaAvailable?: boolean;
	/** Whether another stage has the `Trust` challenge: a server has one of them. */
	trustTaken?: boolean;
}>();

const emit = defineEmits<{
	save: [body: VerificationStageInput];
	delete: [];
}>();

const { ts } = useI18n();

const formId = useId();
const enabledId = useId();
const problemRef = useTemplateRef<HTMLElement>("problemRef");

const draft = ref<VerificationStageDraft>(createVerificationStageDraft());
// The problems are shown once a save was tried, and follow the edits after.
const triedToSave = ref(false);

// Each opening starts from the stage, or from a new one.
watch(
	open,
	(isOpen) => {
		if (!isOpen) return;
		draft.value = stage ? verificationStageToDraft(stage) : createVerificationStageDraft();
		triedToSave.value = false;
	},
	{ immediate: true },
);

const title = computed(() =>
	stage
		? ts("guild_settings.verification_stages.editor.edit_title", { name: stage.name })
		: ts("guild_settings.verification_stages.editor.new_title"),
);

const audienceItems = computed(() => [
	{
		description: ts("guild_settings.verification_stages.editor.audience_everyone_help"),
		label: ts("guild_settings.verification_stages.chips.audience.Everyone"),
		value: "Everyone" as const,
	},
	{
		description: ts("guild_settings.verification_stages.editor.audience_flagged_help"),
		label: ts("guild_settings.verification_stages.chips.audience.Flagged"),
		value: "Flagged" as const,
	},
]);

const triggerItems = computed(() => [
	{
		description: ts("guild_settings.verification_stages.editor.trigger_join_help"),
		label: ts("guild_settings.verification_stages.chips.trigger.Join"),
		value: "Join" as const,
	},
	{
		description: ts("guild_settings.verification_stages.editor.trigger_native_help"),
		label: ts("guild_settings.verification_stages.chips.trigger.NativeOnboarding"),
		value: "NativeOnboarding" as const,
	},
]);

// Literal keys, one per challenge, so the i18n report sees each.
const CHALLENGE_COPY = {
	Button: {
		description: "guild_settings.verification_stages.editor.challenge_button_help",
		label: "guild_settings.verification_stages.chips.challenge.Button",
	},
	Captcha: {
		description: "guild_settings.verification_stages.editor.challenge_captcha_help",
		label: "guild_settings.verification_stages.chips.challenge.Captcha",
	},
	Emoji: {
		description: "guild_settings.verification_stages.editor.challenge_emoji_help",
		label: "guild_settings.verification_stages.chips.challenge.Emoji",
	},
	Question: {
		description: "guild_settings.verification_stages.editor.challenge_question_help",
		label: "guild_settings.verification_stages.chips.challenge.Question",
	},
	Trust: {
		description: "guild_settings.verification_stages.editor.challenge_trust_help",
		label: "guild_settings.verification_stages.chips.challenge.Trust",
	},
} as const;

// What the site cannot check, or another stage has already, is not offered, but
// a stage that has it keeps showing it, so the editor does not change the
// challenge by opening.
function isOffered(challenge: VerificationChallenge): boolean {
	switch (challenge) {
		case "Captcha":
			return captchaAvailable;
		case "Trust":
			return !trustTaken;
		default:
			return true;
	}
}

const challengeItems = computed(() =>
	VerificationChallenges.filter((value) => isOffered(value) || stage?.challenge === value).map(
		(value) => ({
			description: ts(CHALLENGE_COPY[value].description),
			disabled: !isOffered(value),
			label: ts(CHALLENGE_COPY[value].label),
			value,
		}),
	),
);

const failureItems = computed(() => [
	{
		description: ts("guild_settings.verification_stages.editor.failure_none_help"),
		label: ts("guild_settings.verification_stages.editor.failure_none"),
		value: "None" as const,
	},
	{
		description: ts("guild_settings.verification_stages.editor.failure_kick_help"),
		label: ts("guild_settings.verification_stages.editor.failure_kick"),
		value: "Kick" as const,
	},
	{
		description: ts("guild_settings.verification_stages.editor.failure_timeout_help"),
		disabled: draft.value.challenge === "Trust",
		label: ts("guild_settings.verification_stages.editor.failure_timeout"),
		value: "Timeout" as const,
	},
]);

const parsed = computed(() =>
	parseVerificationStage(verificationStageDraftToInput(draft.value), {
		captchaAvailable,
		keepsCaptcha: stage?.challenge === "Captcha",
		trustTaken,
	}),
);

const shownProblem = computed(() => {
	if (triedToSave.value && !parsed.value.ok) {
		return ts(VERIFICATION_STAGE_PROBLEM_KEYS[parsed.value.problem]);
	}
	return errorMessage;
});

async function submit() {
	triedToSave.value = true;
	if (!parsed.value.ok) {
		await nextTick();
		problemRef.value?.focus();
		return;
	}
	emit("save", parsed.value.value);
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

/* The cards of a choice side by side from the width where each still reads in a few lines. */
:deep(.ob-cards) {
	@apply grid grid-cols-1 gap-2 sm:grid-cols-2;
}

.ob-note {
	@apply flex items-start gap-2 rounded-lg px-3 py-2.5 text-[0.8125rem] leading-normal;
	background-color: color-mix(in oklab, var(--color-error) 12%, transparent);
	border: 1px solid color-mix(in oklab, var(--color-error) 40%, transparent);
}

.ob-note:focus-visible {
	outline: 2px solid var(--color-primary);
	outline-offset: 2px;
}

.ob-note :deep(svg) {
	color: var(--color-error);
}
</style>

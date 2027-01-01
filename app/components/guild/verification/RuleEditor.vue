<template>
	<ManaModal
		size="lg"
		v-model:open="open"
		:title="title"
		:subtitle="ts('guild_settings.verification.editor.description')"
		:dismissable="!saving"
	>
		<template #default>
			<form :id="formId" class="flex flex-col gap-4.5" novalidate @submit.prevent="submit">
				<div class="flex items-end gap-3">
					<UFormField
						class="min-w-0 flex-auto"
						:label="ts('guild_settings.verification.editor.name')"
						required
					>
						<ManaTextInput
							v-model="draft.name"
							:maxlength="VerificationRuleLimits.ruleName"
							:placeholder="ts('guild_settings.verification.editor.name_placeholder')"
							autocomplete="off"
						/>
					</UFormField>
					<div class="flex shrink-0 flex-col items-center gap-1.5 pb-1">
						<span :id="enabledId" class="text-xs font-semibold text-muted">
							{{ ts("guild_settings.verification.editor.enabled") }}
						</span>
						<ManaSwitch v-model="draft.enabled" :aria-labelledby="enabledId" />
					</div>
				</div>

				<fieldset class="min-w-0">
					<legend class="mb-1.5 text-sm font-medium">
						{{ ts("guild_settings.verification.editor.conditions") }}
					</legend>
					<div class="jg-options">
						<GuildVerificationOption
							v-model="draft.accountAge"
							:label="ts('guild_settings.verification.editor.account_age')"
							:description="ts('guild_settings.verification.editor.account_age_help')"
						>
							<ManaTextInput
								:model-value="String(draft.accountAgeDays ?? '')"
								inputmode="numeric"
								class="w-22"
								:full-width="false"
								:aria-label="ts('guild_settings.verification.editor.days_aria')"
								@update:model-value="
									draft.accountAgeDays = parseVerificationDays($event)
								"
							/>
							<span class="text-[0.8125rem] text-muted">
								{{ ts("guild_settings.verification.editor.days") }}
							</span>
						</GuildVerificationOption>
						<GuildVerificationOption
							v-model="draft.nameContains"
							:label="ts('guild_settings.verification.editor.name_contains')"
							:description="
								ts('guild_settings.verification.editor.name_contains_help')
							"
						>
							<ManaTextInput
								:model-value="draft.nameContainsText"
								:maxlength="VerificationRuleLimits.nameContains"
								:placeholder="
									ts(
										'guild_settings.verification.editor.name_contains_placeholder',
									)
								"
								:aria-label="
									ts('guild_settings.verification.editor.name_contains_aria')
								"
								@update:model-value="
									draft.nameContainsText = clampVerificationNameText(
										String($event),
									)
								"
							/>
						</GuildVerificationOption>
						<GuildVerificationOption
							v-model="draft.defaultAvatar"
							:label="ts('guild_settings.verification.editor.default_avatar')"
							:description="
								ts('guild_settings.verification.editor.default_avatar_help')
							"
						/>
						<GuildVerificationOption
							v-model="draft.generatedName"
							:label="ts('guild_settings.verification.editor.generated_name')"
							:description="
								ts('guild_settings.verification.editor.generated_name_help')
							"
						/>
						<GuildVerificationOption
							v-model="draft.unverifiedBot"
							:label="ts('guild_settings.verification.editor.unverified_bot')"
							:description="
								ts('guild_settings.verification.editor.unverified_bot_help')
							"
						/>
					</div>
				</fieldset>

				<fieldset class="min-w-0">
					<legend class="mb-1.5 text-sm font-medium">
						{{ ts("guild_settings.verification.editor.actions") }}
					</legend>
					<div class="jg-options">
						<!-- A rule that flags can still be unticked once no stage holds them. -->
						<GuildVerificationOption
							:model-value="draft.verify"
							:label="ts('guild_settings.verification.editor.flag')"
							:description="ts('guild_settings.verification.editor.flag_help')"
							:disabled="!canHold && !draft.verify"
							:note="
								canHold
									? undefined
									: ts('guild_settings.verification.editor.flag_off')
							"
							@update:model-value="draft = toggleVerificationHold(draft)"
						/>
						<GuildVerificationOption
							:model-value="draft.giveRole"
							:label="ts('guild_settings.verification.editor.role')"
							:description="ts('guild_settings.verification.editor.role_help')"
							@update:model-value="draft = toggleVerificationRole(draft)"
						>
							<SelectRole
								v-model="draft.roleId"
								class="min-w-0 flex-auto"
								hide-label
								:guild="guild"
								:label="ts('guild_settings.verification.editor.role_aria')"
								:empty-label="ts('guild_settings.verification.editor.pick_role')"
							/>
						</GuildVerificationOption>
						<GuildVerificationOption
							v-model="draft.directMessage"
							:label="ts('guild_settings.verification.editor.direct_message')"
							:description="
								ts('guild_settings.verification.editor.direct_message_help')
							"
						/>
						<GuildVerificationOption
							v-model="draft.alert"
							:label="ts('guild_settings.verification.editor.alert')"
							:description="ts('guild_settings.verification.editor.alert_help')"
						>
							<SelectChannel
								v-model="draft.alertChannelId"
								class="min-w-0 flex-auto"
								hide-label
								:guild="guild"
								:label="ts('guild_settings.verification.editor.alert_aria')"
								:empty-label="ts('guild_settings.verification.editor.pick_channel')"
							/>
						</GuildVerificationOption>
						<GuildVerificationOption
							:model-value="draft.hardAction === 'Kick'"
							:label="ts('guild_settings.verification.editor.kick')"
							:description="ts('guild_settings.verification.editor.kick_help')"
							@update:model-value="
								draft = toggleVerificationHardAction(draft, 'Kick')
							"
						/>
						<GuildVerificationOption
							:model-value="draft.hardAction === 'Ban'"
							:label="ts('guild_settings.verification.editor.ban')"
							:description="ts('guild_settings.verification.editor.ban_help')"
							@update:model-value="draft = toggleVerificationHardAction(draft, 'Ban')"
						/>
					</div>
				</fieldset>

				<div class="flex flex-col gap-2">
					<div
						v-if="shownProblem"
						ref="problemRef"
						class="jg-note jg-note--error"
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
					<p class="jg-note jg-note--info" aria-live="polite">
						<UIcon
							name="ic:round-info"
							class="mt-0.5 size-4 shrink-0"
							aria-hidden="true"
						/>
						<span>{{ summary }}</span>
					</p>
				</div>
			</form>
		</template>

		<template #footer>
			<div class="flex w-full flex-wrap items-center justify-end gap-2">
				<ManaButton
					variant="critical-secondary"
					v-if="rule"
					class="mr-auto"
					:disabled="saving"
					@click="emit('delete')"
				>
					{{ ts("guild_settings.verification.editor.delete") }}
				</ManaButton>
				<ManaButton variant="secondary" :disabled="saving" @click="open = false">
					{{ ts("guild_settings.verification.editor.cancel") }}
				</ManaButton>
				<ManaButton variant="primary" type="submit" :form="formId" :loading="saving">
					{{
						rule
							? ts("guild_settings.verification.editor.save")
							: ts("guild_settings.verification.editor.create")
					}}
				</ManaButton>
			</div>
		</template>
	</ManaModal>
</template>

<script setup lang="ts">
import type { VerificationRule, VerificationRuleInput } from "#shared/utils/verification";
import type { DeepReadonly } from "@sapphire/utilities";
import type { VerificationRuleErrorCode } from "~/composables/useVerificationRules";

const open = defineModel<boolean>("open", { required: true });

const {
	rule = null,
	canHold,
	guild,
	saving = false,
	errorCode = null,
} = defineProps<{
	/** The rule to edit, or `null` to create one. */
	rule?: VerificationRule | null;
	/** Whether a stage that is on holds the flagged members. */
	canHold: boolean;
	/** `undefined` while the guild has not loaded: the pickers are then empty. */
	guild:
		| DeepReadonly<ValuesType<NonNullable<TransformedLoginData["transformedGuilds"]>>>
		| undefined;
	saving?: boolean;
	/** Why the server refused the last save, if it did. */
	errorCode?: VerificationRuleErrorCode | null;
}>();

const emit = defineEmits<{
	save: [body: VerificationRuleInput];
	delete: [];
}>();

const i18n = useI18n();
const { ts } = i18n;
const { locale } = useAppLocale();
const names = useVerificationNames();

const formId = useId();
const enabledId = useId();
const problemRef = useTemplateRef<HTMLElement>("problemRef");

const draft = ref<VerificationRuleDraft>(createVerificationRuleDraft(canHold));
// The problems are shown once a save was tried, and follow the edits after.
const triedToSave = ref(false);

// Each opening starts from the rule, or from a new one.
watch(
	open,
	(isOpen) => {
		if (!isOpen) return;
		draft.value = rule ? verificationRuleToDraft(rule) : createVerificationRuleDraft(canHold);
		triedToSave.value = false;
	},
	{ immediate: true },
);

const title = computed(() =>
	rule
		? ts("guild_settings.verification.editor.edit_title", { name: rule.name })
		: ts("guild_settings.verification.editor.new_title"),
);

const input = computed(() => verificationDraftToInput(draft.value));
const problem = computed(() => validateVerificationRule(input.value, { canHold }));

const shownProblem = computed(() => {
	if (triedToSave.value && problem.value) return ts(VERIFICATION_PROBLEM_KEYS[problem.value]);
	return errorCode ? ts(verificationRuleErrorKey(errorCode)) : null;
});

const summary = computed(() => verificationRuleSummary(input.value, i18n, names, locale.value));

async function submit() {
	triedToSave.value = true;
	if (problem.value) {
		await nextTick();
		problemRef.value?.focus();
		return;
	}
	emit("save", input.value);
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

/* One column: every row is as wide as the dialog, so the field of a ticked one never floats. */
.jg-options {
	@apply flex flex-col gap-2;
}

.jg-note {
	@apply flex items-start gap-2 rounded-lg px-3 py-2.5 text-[0.8125rem] leading-normal;
}

.jg-note:focus-visible {
	outline: 2px solid var(--color-primary);
	outline-offset: 2px;
}

.jg-note--error {
	background-color: color-mix(in oklab, var(--color-error) 12%, transparent);
	border: 1px solid color-mix(in oklab, var(--color-error) 40%, transparent);
}

.jg-note--error :deep(svg) {
	color: var(--color-error);
}

.jg-note--info {
	background-color: color-mix(in oklab, var(--color-primary) 12%, transparent);
	border: 1px solid color-mix(in oklab, var(--color-primary) 40%, transparent);
}

.jg-note--info :deep(svg) {
	color: var(--color-primary);
}
</style>

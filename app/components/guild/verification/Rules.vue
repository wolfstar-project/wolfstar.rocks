<template>
	<section class="console-card" :aria-labelledby="headingId">
		<div class="jg-heading">
			<h2 :id="headingId">{{ ts("guild_settings.verification.rules.title") }}</h2>
			<span class="jg-heading-rule" aria-hidden="true"></span>
			<span class="jg-count">
				{{
					ts("guild_settings.verification.rules.count", {
						count: rules.length,
						max: MaximumVerificationRules,
					})
				}}
			</span>
			<ManaButton
				variant="primary"
				v-if="rules.length < MaximumVerificationRules"
				size="sm"
				:disabled="isLoading || hasFailed"
				@click="openEditor(null)"
			>
				{{ ts("guild_settings.verification.rules.new") }}
			</ManaButton>
		</div>
		<p class="mt-1.5 text-[0.8125rem] leading-normal text-muted">
			{{ ts("guild_settings.verification.rules.help") }}
		</p>

		<div class="mt-4">
			<div
				v-if="isLoading"
				class="grid grid-cols-1 gap-3 @3xl:grid-cols-2"
				role="status"
				:aria-label="ts('guild_settings.verification.rules.loading_aria')"
			>
				<USkeleton v-for="n in 2" :key="n" class="h-40 w-full rounded-xl" />
			</div>

			<div v-else-if="hasFailed" class="jg-empty" role="alert">
				<p class="text-toned">{{ ts("guild_settings.verification.rules.load_failed") }}</p>
				<ManaButton variant="secondary" @click="refresh()">
					{{ ts("guild_settings.verification.rules.retry") }}
				</ManaButton>
			</div>

			<div v-else-if="rules.length === 0" class="jg-empty">
				<span class="jg-empty-icon" aria-hidden="true">
					<UIcon name="ic:round-verified-user" class="size-6 text-muted" />
				</span>
				<p class="text-base font-bold">
					{{ ts("guild_settings.verification.rules.empty_title") }}
				</p>
				<p class="max-w-95 text-[0.8125rem] leading-[1.55] text-muted">
					{{ ts("guild_settings.verification.rules.empty_description") }}
				</p>
				<ManaButton variant="primary" size="sm" @click="openEditor(null)">
					{{ ts("guild_settings.verification.rules.new") }}
				</ManaButton>
			</div>

			<ul v-else class="grid grid-cols-1 gap-3 @3xl:grid-cols-2">
				<li v-for="rule in rules" :key="rule.id" class="flex">
					<GuildVerificationRuleCard
						class="w-full"
						:rule="rule"
						:busy="busyRuleId === rule.id"
						@toggle="toggleRule(rule, $event)"
						@edit="openEditor(rule)"
						@delete="ruleToDelete = rule"
					/>
				</li>
			</ul>
		</div>

		<GuildVerificationRuleEditor
			v-model:open="editorOpen"
			:rule="editedRule"
			:can-hold="canHold"
			:guild="guildData"
			:saving="saving"
			:error-code="editorErrorCode"
			@save="saveRule"
			@delete="askDeleteFromEditor"
		/>

		<ManaModal
			:open="ruleToDelete !== null"
			:title="ts('guild_settings.verification.rules.delete_title')"
			:subtitle="
				ts('guild_settings.verification.rules.delete_description', {
					name: ruleToDelete?.name ?? '',
				})
			"
			:dismissable="!saving"
			@update:open="!$event && (ruleToDelete = null)"
		>
			<template #footer>
				<div class="flex w-full justify-end gap-2">
					<ManaButton variant="secondary" :disabled="saving" @click="ruleToDelete = null">
						{{ ts("guild_settings.verification.editor.cancel") }}
					</ManaButton>
					<ManaButton variant="critical-primary" :loading="saving" @click="confirmDelete">
						{{ ts("guild_settings.verification.rules.delete_confirm") }}
					</ManaButton>
				</div>
			</template>
		</ManaModal>
	</section>
</template>

<script setup lang="ts">
import type { VerificationRule, VerificationRuleInput } from "#shared/utils/verification";
import type { VerificationRuleErrorCode } from "~/composables/useVerificationRules";
const { canHold } = defineProps<{
	/** Whether a stage that is on holds the members a rule flags. */
	canHold: boolean;
}>();
const emit = defineEmits<{
	/** A rule was created, changed or deleted: what is blocked may be different now. */
	changed: [];
}>();

/**
 * The rules of the open server. A rule is a row of its own, written at
 * once like an auto-moderation rule, not staged with the settings.
 */
const { ts } = useI18n();
const toast = useToast();
const { guildData } = useGuildData();
const { activeGuildId } = useActiveGuild();

const { createRule, deleteRule, refresh, rules, status, updateRule } =
	useVerificationRules(activeGuildId);

const headingId = useId();

const isLoading = computed(
	() => (status.value === "idle" || status.value === "pending") && rules.value.length === 0,
);
const hasFailed = computed(() => status.value === "error" && rules.value.length === 0);

const editorOpen = ref(false);
const editedRule = ref<VerificationRule | null>(null);
const editorErrorCode = ref<VerificationRuleErrorCode | null>(null);
const ruleToDelete = ref<VerificationRule | null>(null);
const saving = ref(false);
const busyRuleId = ref<string | null>(null);

function openEditor(rule: VerificationRule | null) {
	editedRule.value = rule;
	editorErrorCode.value = null;
	editorOpen.value = true;
}

function notifyFailure(code: VerificationRuleErrorCode) {
	toast.add({
		color: "error",
		description: ts(verificationRuleErrorKey(code)),
		icon: "heroicons:x-circle",
		title: ts("guild_settings.save_failed"),
	});
}

function notifySuccess(titleKey: string, name: string) {
	toast.add({
		color: "success",
		description: ts("guild_settings.verification.rules.toasts.applies"),
		icon: "heroicons:check-circle",
		title: ts(titleKey, { name }),
	});
}

async function saveRule(body: VerificationRuleInput) {
	saving.value = true;
	editorErrorCode.value = null;
	const target = editedRule.value;
	const result = target ? await updateRule(target.id, body) : await createRule(body);
	saving.value = false;

	if (!result.ok) {
		editorErrorCode.value = result.code;
		notifyFailure(result.code);
		return;
	}

	editorOpen.value = false;
	emit("changed");
	notifySuccess(
		target
			? "guild_settings.verification.rules.toasts.saved"
			: "guild_settings.verification.rules.toasts.created",
		result.value.name,
	);
}

async function toggleRule(rule: VerificationRule, enabled: boolean) {
	busyRuleId.value = rule.id;
	const result = await updateRule(rule.id, { enabled });
	busyRuleId.value = null;
	if (result.ok) emit("changed");
	else notifyFailure(result.code);
}

function askDeleteFromEditor() {
	const rule = editedRule.value;
	editorOpen.value = false;
	ruleToDelete.value = rule;
}

async function confirmDelete() {
	const rule = ruleToDelete.value;
	if (!rule) return;

	saving.value = true;
	const result = await deleteRule(rule.id);
	saving.value = false;
	ruleToDelete.value = null;

	if (result.ok) {
		emit("changed");
		notifySuccess("guild_settings.verification.rules.toasts.deleted", rule.name);
	} else {
		notifyFailure(result.code);
	}
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.jg-heading {
	@apply flex flex-wrap items-center gap-3;
}

.jg-heading h2 {
	@apply text-[1.0625rem] font-semibold whitespace-nowrap;
}

.jg-heading-rule {
	@apply h-px min-w-6 flex-1;
	background-color: var(--console-border);
}

/* The design system's soft badge: a blurple tint. */
.jg-count {
	@apply inline-flex h-6.5 items-center rounded-full bg-primary/15 px-2.5 text-xs font-semibold text-primary tabular-nums theme-light:text-default;
}

.jg-empty {
	@apply flex flex-col items-center gap-2.5 rounded-[10px] px-6 py-8 text-center;
	border: 1px dashed var(--console-border);
}

.jg-empty-icon {
	@apply flex size-13 items-center justify-center rounded-full;
	background-color: var(--console-active);
}
</style>

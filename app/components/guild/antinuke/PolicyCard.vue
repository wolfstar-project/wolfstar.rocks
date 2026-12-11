<template>
	<section class="console-card flex flex-col gap-4" :aria-labelledby="headingId">
		<div class="flex items-start gap-3">
			<span
				class="flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors duration-(--motion-base) ease-console"
				:class="
					draft.enabled ? 'bg-primary/15 text-primary' : 'bg-base-content/8 text-muted'
				"
				aria-hidden="true"
			>
				<UIcon :name="ANTI_NUKE_CATEGORY_ICONS[policy.category]" class="size-5" />
			</span>
			<div class="min-w-0 flex-1">
				<div class="flex flex-wrap items-center gap-2">
					<h3 :id="headingId" class="text-base font-bold">{{ categoryLabel }}</h3>
					<GuildLogsPill :tone="policy.isDefault ? 'neutral' : 'primary'">
						{{
							policy.isDefault
								? ts("guild_settings.antinuke.policies.default_badge")
								: ts("guild_settings.antinuke.policies.custom_badge")
						}}
					</GuildLogsPill>
				</div>
				<p class="mt-0.5 text-[0.8125rem] leading-snug text-muted">
					{{ ts(ANTI_NUKE_CATEGORY_HELP_KEYS[policy.category]) }}
				</p>
			</div>
			<ManaSwitch
				v-model="draft.enabled"
				class="shrink-0"
				:disabled="!canEdit || busy"
				:aria-label="
					ts('guild_settings.antinuke.policies.enabled_aria', { category: categoryLabel })
				"
			/>
		</div>

		<div class="grid gap-4 @lg:grid-cols-2">
			<UFormField
				:label="ts('guild_settings.antinuke.policies.threshold')"
				:help="
					ts('guild_settings.antinuke.policies.threshold_help', {
						max: ANTI_NUKE_THRESHOLD.maximum,
						min: ANTI_NUKE_THRESHOLD.minimum,
					})
				"
				:error="errors.threshold"
			>
				<ManaNumberInput
					v-model="draft.threshold"
					:min="ANTI_NUKE_THRESHOLD.minimum"
					:max="ANTI_NUKE_THRESHOLD.maximum"
					:disabled="!canEdit || busy"
				/>
			</UFormField>

			<UFormField
				:label="ts('guild_settings.antinuke.policies.window')"
				:help="ts('guild_settings.antinuke.policies.window_help')"
				:error="errors.window"
			>
				<GuildAutomodDurationInput
					v-model="windowMilliseconds"
					:label="ts('guild_settings.antinuke.policies.window')"
					:steps="WINDOW_STEPS"
					:disabled="!canEdit || busy"
				/>
			</UFormField>

			<UFormField :label="ts('guild_settings.antinuke.policies.punishment')">
				<ManaSelect
					v-model="draft.punishment"
					:items="punishmentItems"
					class="w-full"
					:disabled="!canEdit || busy"
					:aria-label="ts('guild_settings.antinuke.policies.punishment')"
				/>
			</UFormField>

			<UFormField
				v-if="draft.punishment === 'Timeout'"
				:label="ts('guild_settings.antinuke.policies.duration')"
				:help="ts('guild_settings.antinuke.policies.duration_help')"
				:error="errors.duration"
			>
				<GuildAutomodDurationInput
					v-model="durationMilliseconds"
					:label="ts('guild_settings.antinuke.policies.duration')"
					:disabled="!canEdit || busy"
				/>
			</UFormField>
		</div>

		<p v-if="failure" class="text-[0.8125rem] text-error" role="alert">{{ failure }}</p>

		<div v-if="canEdit" class="flex flex-wrap justify-end gap-2">
			<ManaButton
				v-if="!policy.isDefault"
				variant="secondary"
				size="sm"
				:disabled="busy"
				:aria-label="
					ts('guild_settings.antinuke.policies.restore_aria', { category: categoryLabel })
				"
				@click="restoreDefault"
			>
				{{ ts("guild_settings.antinuke.policies.restore") }}
			</ManaButton>
			<ManaButton
				variant="primary"
				size="sm"
				:disabled="busy || !dirty || hasErrors"
				:loading="busy"
				:aria-label="
					ts('guild_settings.antinuke.policies.save_aria', { category: categoryLabel })
				"
				@click="submit"
			>
				{{ ts("guild_settings.antinuke.policies.save") }}
			</ManaButton>
		</div>
	</section>
</template>

<script setup lang="ts">
import type { AntiNukePolicyData, AntiNukePolicyView } from "#shared/utils/anti-nuke";
import type {
	AntiNukePolicyErrorCode,
	AntiNukePolicyResult,
} from "~/composables/useAntiNukePolicies";

/**
 * The policy of one category: the numbers and the punishment, kept as a draft
 * until Save, which writes this category alone. A category on the default has
 * no row; Restore default deletes it.
 */
const { policy, canEdit, actions } = defineProps<{
	policy: AntiNukePolicyView;
	canEdit: boolean;
	actions: {
		save: (data: AntiNukePolicyData) => Promise<AntiNukePolicyResult<AntiNukePolicyView>>;
		restore: () => Promise<AntiNukePolicyResult<AntiNukePolicyView>>;
	};
}>();

const { ts } = useI18n();
const toast = useToast();

const headingId = useId();
const categoryLabel = computed(() => ts(ANTI_NUKE_CATEGORY_LABEL_KEYS[policy.category]));

/**
 * The `+` buttons of the window, in milliseconds. The window stops at an hour
 * (`ANTI_NUKE_WINDOW`), so a day or an hour would only push it past the limit.
 */
const WINDOW_STEPS = [10_000, 60_000, 600_000] as const;

/** What a timeout lasts when the admin picks it on a category that had none, in seconds. */
const FALLBACK_TIMEOUT = 3600;

function toDraft(source: AntiNukePolicyView): AntiNukePolicyData {
	return {
		duration: source.duration,
		enabled: source.enabled,
		punishment: source.punishment,
		threshold: source.threshold,
		window: source.window,
	};
}

const draft = reactive<AntiNukePolicyData>(toDraft(policy));

function sameStored(a: AntiNukePolicyView, b: AntiNukePolicyView): boolean {
	const left = toDraft(a);
	const right = toDraft(b);
	return (
		a.isDefault === b.isDefault &&
		left.enabled === right.enabled &&
		left.threshold === right.threshold &&
		left.window === right.window &&
		left.punishment === right.punishment &&
		left.duration === right.duration
	);
}

// A policy that was saved, restored or changed elsewhere becomes the new draft.
// A read of the whole list after another category's save hands this card a new
// object with the same values, and that must not discard what is typed here.
watch(
	() => policy,
	(next, previous) => {
		if (previous && sameStored(next, previous)) return;
		Object.assign(draft, toDraft(next));
	},
);

// The inputs speak milliseconds; the policy keeps seconds.
const windowMilliseconds = computed({
	get: () => draft.window * 1000,
	set: (value: number) => {
		draft.window = Math.round(value / 1000);
	},
});
const durationMilliseconds = computed({
	get: () => (draft.duration ?? FALLBACK_TIMEOUT) * 1000,
	set: (value: number) => {
		draft.duration = Math.round(value / 1000);
	},
});

// A timeout needs a length; every other punishment has none.
watch(
	() => draft.punishment,
	(punishment) => {
		draft.duration = punishment === "Timeout" ? (draft.duration ?? FALLBACK_TIMEOUT) : null;
	},
);

const punishmentItems = computed(() =>
	ANTI_NUKE_PUNISHMENTS.map((value) => ({
		label: ts(ANTI_NUKE_PUNISHMENT_KEYS[value]),
		value,
	})),
);

function rangeError(value: number, range: { minimum: number; maximum: number }): boolean {
	return !Number.isInteger(value) || value < range.minimum || value > range.maximum;
}

const errors = computed(() => ({
	duration:
		draft.punishment === "Timeout" && rangeError(draft.duration ?? 0, ANTI_NUKE_TIMEOUT)
			? ts("guild_settings.antinuke.policies.errors.duration")
			: undefined,
	threshold: rangeError(draft.threshold, ANTI_NUKE_THRESHOLD)
		? ts("guild_settings.antinuke.policies.errors.threshold", {
				max: ANTI_NUKE_THRESHOLD.maximum,
				min: ANTI_NUKE_THRESHOLD.minimum,
			})
		: undefined,
	window: rangeError(draft.window, ANTI_NUKE_WINDOW)
		? ts("guild_settings.antinuke.policies.errors.window")
		: undefined,
}));

const hasErrors = computed(() => Object.values(errors.value).some(Boolean));

const dirty = computed(() => {
	const saved = toDraft(policy);
	return (
		saved.enabled !== draft.enabled ||
		saved.threshold !== draft.threshold ||
		saved.window !== draft.window ||
		saved.punishment !== draft.punishment ||
		saved.duration !== draft.duration
	);
});

useAntiNukePolicyDrafts().track(headingId, () => canEdit && dirty.value);

const busy = ref(false);
const failure = ref<string | null>(null);

const FAILURE_KEYS: Record<AntiNukePolicyErrorCode, string> = {
	generic: "guild_settings.antinuke.policies.errors.generic",
	invalid: "guild_settings.antinuke.policies.errors.invalid",
	notTrusted: "guild_settings.antinuke.policies.errors.not_trusted",
	ownerOnly: "guild_settings.antinuke.policies.errors.not_trusted",
	unknown: "guild_settings.antinuke.policies.errors.unknown",
};

async function run(
	request: () => Promise<AntiNukePolicyResult<AntiNukePolicyView>>,
	successTitle: string,
) {
	busy.value = true;
	failure.value = null;
	const result = await request();
	busy.value = false;
	if (result.ok) {
		toast.add({
			color: "success",
			description: ts("guild_settings.antinuke.policies.saved_description"),
			icon: "heroicons:check-circle",
			title: successTitle,
		});
		return;
	}
	failure.value = ts(FAILURE_KEYS[result.code]);
}

function submit() {
	if (hasErrors.value) return;
	return run(
		() =>
			actions.save({
				...draft,
				duration: draft.punishment === "Timeout" ? draft.duration : null,
			}),
		ts("guild_settings.antinuke.policies.saved_title", { category: categoryLabel.value }),
	);
}

function restoreDefault() {
	return run(
		() => actions.restore(),
		ts("guild_settings.antinuke.policies.restored_title", { category: categoryLabel.value }),
	);
}
</script>

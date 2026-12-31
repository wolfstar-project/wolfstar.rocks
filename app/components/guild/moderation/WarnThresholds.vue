<template>
	<section class="thresholds-card console-card" :aria-labelledby="headingId">
		<div class="thresholds-heading">
			<h2 :id="headingId">{{ ts("guild_settings.warn_thresholds.title") }}</h2>
			<span class="thresholds-rule" aria-hidden="true"></span>
			<UBadge color="neutral" variant="subtle">
				{{
					ts("guild_settings.warn_thresholds.count", {
						count: thresholds.length,
						maximum: MAXIMUM_WARN_THRESHOLDS,
					})
				}}
			</UBadge>
		</div>
		<p class="mt-1.5 text-[0.8125rem] text-muted">
			{{ ts("guild_settings.warn_thresholds.help") }}
		</p>

		<form
			class="thresholds-form"
			:aria-label="ts('guild_settings.warn_thresholds.form_aria')"
			@submit.prevent="submit"
		>
			<UFormField
				:label="ts('guild_settings.warn_thresholds.fields.count')"
				:name="`${formId}-count`"
			>
				<UInputNumber
					v-model="draft.count"
					color="neutral"
					:ui="MANA_FIELD_UI"
					:increment="{ color: 'neutral' }"
					:decrement="{ color: 'neutral' }"
					:min="WARN_THRESHOLD_COUNT.minimum"
					:max="WARN_THRESHOLD_COUNT.maximum"
					:step="1"
					class="w-full"
				/>
			</UFormField>
			<UFormField
				:label="ts('guild_settings.warn_thresholds.fields.period')"
				:name="`${formId}-period`"
				:help="ts('guild_settings.warn_thresholds.period_hint')"
			>
				<GuildAutomodDurationInput
					v-model="draft.period"
					nuxt-ui
					:label="ts('guild_settings.warn_thresholds.fields.period')"
				/>
			</UFormField>
			<UFormField
				:label="ts('guild_settings.warn_thresholds.fields.action')"
				:name="`${formId}-action`"
			>
				<USelect
					v-model="draft.action"
					:items="actionItems"
					color="neutral"
					:ui="MANA_FIELD_UI"
					class="w-full"
				/>
			</UFormField>
			<UFormField
				:label="ts('guild_settings.warn_thresholds.fields.duration')"
				:name="`${formId}-duration`"
			>
				<GuildAutomodDurationInput
					v-model="draft.duration"
					nuxt-ui
					:label="ts('guild_settings.warn_thresholds.fields.duration')"
					:disabled="!timed"
				/>
				<template v-if="timed" #help>
					<span class="block">{{
						ts("guild_settings.warn_thresholds.permanent_hint")
					}}</span>
					<span v-if="muteMethod" class="block">{{ muteMethod }}</span>
				</template>
			</UFormField>

			<div class="thresholds-submit">
				<ManaButton
					variant="primary"
					type="submit"
					:loading="saving"
					:disabled="atLimit"
					:icon="replacing ? 'ic:round-check' : 'ic:round-add'"
				>
					{{
						replacing
							? ts("guild_settings.warn_thresholds.replace")
							: ts("guild_settings.warn_thresholds.add")
					}}
				</ManaButton>
			</div>
		</form>

		<p v-if="formError" class="mt-2 text-sm text-error" role="alert">{{ formError }}</p>
		<p v-else-if="atLimit" class="mt-2 text-[0.8125rem] text-muted">
			{{ ts("guild_settings.warn_thresholds.limit", { maximum: MAXIMUM_WARN_THRESHOLDS }) }}
		</p>
		<UAlert
			v-if="needsMutedRole"
			class="mt-3"
			color="warning"
			variant="subtle"
			icon="ic:round-warning-amber"
			:description="ts('guild_settings.warn_thresholds.no_muted_role')"
		/>

		<DashboardSkeleton v-if="isLoading" kind="table" bare class="mt-4" />
		<UAlert
			v-else-if="error"
			class="mt-4"
			color="error"
			variant="subtle"
			icon="ic:round-error-outline"
			:title="ts('guild_settings.warn_thresholds.load_failed')"
			:actions="[{ label: ts('guild_settings.auto.retry'), onClick: () => refresh() }]"
		/>
		<template v-else>
			<p v-if="shown.length === 0" class="mt-4 text-[0.8125rem] text-muted">
				{{ ts("guild_settings.warn_thresholds.empty") }}
			</p>
			<template v-else>
				<p v-if="usingDefaults" class="mt-4 text-[0.8125rem] text-muted">
					{{ ts("guild_settings.warn_thresholds.defaults_note") }}
				</p>
				<!-- Scrolls sideways on a phone, so the keyboard can reach it too. -->
				<div
					class="mt-3 overflow-x-auto"
					tabindex="0"
					role="region"
					:aria-label="ts('guild_settings.warn_thresholds.table_aria')"
				>
					<table
						class="thresholds-table"
						:aria-label="ts('guild_settings.warn_thresholds.table_aria')"
					>
						<thead>
							<tr>
								<th scope="col">
									{{ ts("guild_settings.warn_thresholds.columns.count") }}
								</th>
								<th scope="col">
									{{ ts("guild_settings.warn_thresholds.columns.period") }}
								</th>
								<th scope="col">
									{{ ts("guild_settings.warn_thresholds.columns.action") }}
								</th>
								<th scope="col">
									{{ ts("guild_settings.warn_thresholds.columns.duration") }}
								</th>
								<th v-if="!usingDefaults" scope="col">
									<span class="sr-only">{{
										ts("guild_settings.auto.columns.actions")
									}}</span>
								</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="threshold in shown" :key="threshold.count">
								<td class="text-sm font-semibold text-highlighted tabular-nums">
									{{ threshold.count }}
								</td>
								<td class="text-[0.8125rem]">
									{{
										threshold.period === 0
											? ts("guild_settings.warn_thresholds.any_time")
											: compactSeconds(threshold.period, locale)
									}}
								</td>
								<td>
									<GuildLogsPill :tone="ACTION_TONES[threshold.action]">
										{{ ts(AUTOMOD_HARD_ACTION_KEYS[threshold.action]) }}
									</GuildLogsPill>
								</td>
								<td class="text-[0.8125rem]">
									{{ durationLabel(threshold) }}
								</td>
								<td v-if="!usingDefaults">
									<span class="flex justify-end gap-1">
										<ManaButton
											variant="icon-only"
											size="sm"
											:aria-label="
												ts('guild_settings.warn_thresholds.edit_aria', {
													count: threshold.count,
												})
											"
											@click="edit(threshold)"
											icon="ic:round-edit"
										/>
										<ManaButton
											variant="icon-only"
											size="sm"
											:aria-label="
												ts('guild_settings.warn_thresholds.remove_aria', {
													count: threshold.count,
												})
											"
											@click="askRemove(threshold)"
											icon="ic:round-close"
										/>
									</span>
								</td>
							</tr>
						</tbody>
					</table>
				</div>
			</template>
		</template>

		<ManaModal
			:open="removeOpen"
			:title="
				ts('guild_settings.warn_thresholds.remove_title', { count: removing?.count ?? 0 })
			"
			:subtitle="
				ts(
					removingLast
						? 'guild_settings.warn_thresholds.remove_last_description'
						: 'guild_settings.warn_thresholds.remove_description',
				)
			"
			:dismissable="removingCount === null"
			@update:open="!$event && closeRemove()"
			@after-leave="removing = null"
		>
			<template #footer>
				<div class="flex w-full justify-end gap-2">
					<ManaButton
						variant="secondary"
						:disabled="removingCount !== null"
						@click="closeRemove()"
					>
						{{ ts("guild_settings.auto.editor.cancel") }}
					</ManaButton>
					<ManaButton
						variant="critical-primary"
						:loading="removingCount !== null"
						@click="confirmRemove"
					>
						{{ ts("guild_settings.warn_thresholds.remove") }}
					</ManaButton>
				</div>
			</template>
		</ManaModal>
	</section>
</template>

<script setup lang="ts">
import type { WarnThreshold, WarnThresholdAction } from "#shared/utils/warn-thresholds";

const { ts } = useI18n();
const { locale } = useAppLocale();
const toast = useToast();
const { activeGuildId } = useActiveGuild();
const { originalGuildSettings } = useGuildSettings();
const { error, refresh, removeThreshold, setThreshold, status, thresholds } =
	useWarnThresholds(activeGuildId);

const headingId = useId();
const formId = useId();

const ACTION_TONES: Record<WarnThresholdAction, "error" | "warning" | "neutral"> = {
	Ban: "error",
	Kick: "warning",
	Mute: "neutral",
	Softban: "warning",
	VoiceKick: "neutral",
};

const actionItems = computed(() =>
	WARN_THRESHOLD_ACTIONS.map((value) => ({ label: ts(AUTOMOD_HARD_ACTION_KEYS[value]), value })),
);

const hasMutedRole = computed(() => Boolean(originalGuildSettings.value?.rolesMuted));
// What decides whether a mute is a timeout, as the bot reads it. The setting
// is on until the settings say otherwise, which is its default.
const muteSettings = computed(() => ({
	moderationMuteTimeout: originalGuildSettings.value?.moderationMuteTimeout ?? true,
	rolesMuted: originalGuildSettings.value?.rolesMuted ?? null,
}));

// The bot holds a server with none of its own to its defaults while the
// setting is on: they are shown, and the first one added replaces them all.
const usingDefaults = computed(
	() =>
		thresholds.value.length === 0 &&
		originalGuildSettings.value?.moderationDefaultWarnThresholds === true,
);
const shown = computed<WarnThreshold[]>(() =>
	usingDefaults.value ? getDefaultWarnThresholds() : thresholds.value,
);

const isLoading = computed(() => status.value === "pending" && thresholds.value.length === 0);

// The fields work in milliseconds; the API keeps whole seconds.
const draft = reactive({
	action: "Mute" as WarnThresholdAction,
	count: 3,
	duration: 30 * 60 * 1000,
	period: 0,
});

const timed = computed(() => isTimedWarnThresholdAction(draft.action));
const replacing = computed(() =>
	thresholds.value.some((threshold) => threshold.count === draft.count),
);
const atLimit = computed(
	() => !replacing.value && thresholds.value.length >= MAXIMUM_WARN_THRESHOLDS,
);
const muteIsTimeout = computed(() => isMuteTimeout(muteSettings.value, draft.duration));
// Without a muted role a mute works only as a timeout.
const needsMutedRole = computed(
	() => draft.action === "Mute" && !hasMutedRole.value && !muteIsTimeout.value,
);
// Said only while the server asks for timeouts: turned off, a mute is the role.
const muteMethod = computed(() => {
	if (draft.action !== "Mute" || !muteSettings.value.moderationMuteTimeout) return undefined;
	return ts(
		muteIsTimeout.value ? "guild_settings.mute.as_timeout" : "guild_settings.mute.as_role",
	);
});

const saving = ref(false);
const submitted = ref(false);
const serverError = ref<string | null>(null);

const toSeconds = (milliseconds: number) => Math.round(milliseconds / 1000);

const clientError = computed(() => {
	const count = draft.count;
	if (
		!Number.isInteger(count) ||
		count < WARN_THRESHOLD_COUNT.minimum ||
		count > WARN_THRESHOLD_COUNT.maximum
	) {
		return ts("guild_settings.warn_thresholds.errors.count", WARN_THRESHOLD_COUNT);
	}
	if (toSeconds(draft.period) > MAXIMUM_WARN_THRESHOLD_SECONDS) {
		return ts("guild_settings.warn_thresholds.errors.period");
	}
	if (timed.value && toSeconds(draft.duration) > MAXIMUM_WARN_THRESHOLD_SECONDS) {
		return ts("guild_settings.warn_thresholds.errors.duration");
	}
	return null;
});

const formError = computed(() =>
	submitted.value && clientError.value ? clientError.value : serverError.value,
);

watch(draft, () => {
	serverError.value = null;
});

function durationLabel(threshold: WarnThreshold): string {
	if (!isTimedWarnThresholdAction(threshold.action)) return "—";
	return threshold.duration === null
		? ts("guild_settings.warn_thresholds.permanent")
		: compactSeconds(threshold.duration, locale.value);
}

function edit(threshold: WarnThreshold) {
	submitted.value = false;
	draft.count = threshold.count;
	draft.action = threshold.action;
	draft.duration = (threshold.duration ?? 0) * 1000;
	draft.period = threshold.period * 1000;
}

const SERVER_ERRORS = {
	generic: "guild_settings.please_try_again",
	invalid: "guild_settings.warn_thresholds.errors.invalid",
	limit: "guild_settings.warn_thresholds.limit",
	unknown: "guild_settings.please_try_again",
} as const;

async function submit() {
	submitted.value = true;
	if (clientError.value || atLimit.value) return;

	const count = draft.count;
	const seconds = toSeconds(draft.duration);
	saving.value = true;
	const result = await setThreshold(count, {
		action: draft.action,
		duration: timed.value && seconds > 0 ? seconds : null,
		period: toSeconds(draft.period),
	});
	saving.value = false;

	if (!result.ok) {
		serverError.value = ts(SERVER_ERRORS[result.code], { maximum: MAXIMUM_WARN_THRESHOLDS });
		return;
	}
	submitted.value = false;
	toast.add({
		color: "success",
		description: ts("guild_settings.warn_thresholds.saved_description", { count }),
		icon: "heroicons:check",
		title: ts("guild_settings.auto.saved_title"),
	});
}

// The threshold stays until the dialog has closed, so its title and text do
// not change while it leaves; whether it is the last one is read on opening.
const removing = shallowRef<WarnThreshold | null>(null);
const removingLast = ref(false);
const removeOpen = ref(false);
const removingCount = ref<number | null>(null);

function askRemove(threshold: WarnThreshold) {
	removing.value = threshold;
	removingLast.value =
		thresholds.value.length === 1 &&
		originalGuildSettings.value?.moderationDefaultWarnThresholds === true;
	removeOpen.value = true;
}

function closeRemove() {
	removeOpen.value = false;
}

async function confirmRemove() {
	const threshold = removing.value;
	if (!threshold) return;
	removingCount.value = threshold.count;
	const result = await removeThreshold(threshold.count);
	removingCount.value = null;
	removeOpen.value = false;

	toast.add(
		result.ok
			? {
					color: "success",
					description: ts("guild_settings.warn_thresholds.removed_description", {
						count: threshold.count,
					}),
					icon: "heroicons:check",
					title: ts("guild_settings.auto.removed_title"),
				}
			: {
					color: "error",
					description: ts("guild_settings.please_try_again"),
					icon: "heroicons:x-circle",
					title: ts("guild_settings.save_failed"),
				},
	);
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.thresholds-heading {
	@apply flex items-center gap-3;
}

.thresholds-heading h2 {
	@apply text-[1.0625rem] font-semibold whitespace-nowrap;
}

.thresholds-rule {
	@apply h-px flex-1;
	background-color: var(--console-border);
}

/* The form asks the card how wide it is, not the viewport: the dashboard's sidebar takes room a media query cannot see. */
.thresholds-card {
	container-type: inline-size;
}

/*
 * One field a row on a phone, two from 32rem, the four of the table's columns
 * (warnings, counted within, action, duration) in one row from 52rem. Hints sit
 * under the fields, so a long one never moves its neighbours.
 */
.thresholds-form {
	@apply mt-4 grid grid-cols-1 items-start gap-x-4 gap-y-5;
}

@container (min-width: 32rem) {
	.thresholds-form {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}

@container (min-width: 52rem) {
	.thresholds-form {
		grid-template-columns: minmax(9rem, 0.6fr) minmax(15rem, 1.4fr) minmax(9rem, 0.8fr) minmax(
				15rem,
				1.4fr
			);
	}
}

.thresholds-submit {
	@apply col-span-full flex;
}

@container (min-width: 32rem) {
	.thresholds-submit {
		justify-content: flex-end;
	}
}

@container (max-width: 31.999rem) {
	.thresholds-submit > * {
		width: 100%;
	}
}

.thresholds-table {
	@apply w-full min-w-140 border-collapse;
}

.thresholds-table th {
	@apply px-2.5 pb-2 text-left text-[0.6875rem] font-bold tracking-[0.06em] uppercase;
	color: var(--ui-text-muted);
}

.thresholds-table td {
	@apply h-12 px-2.5 py-2;
	border-top: 1px solid var(--home-border-subtle);
}
</style>

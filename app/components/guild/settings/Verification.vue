<template>
	<DashboardPageHeader
		:title="ts('guild_settings.verification.title')"
		:description="ts('guild_settings.verification.subtitle')"
	>
		<span v-if="state" class="jg-badge">
			{{ tc("guild_settings.verification_stages.passed_badge", state.week.passed) }}
		</span>
		<span class="jg-badge">
			{{ tc("guild_settings.verification.waiting_badge", queue.waiting.value) }}
		</span>
	</DashboardPageHeader>

	<GuildSettingsForm
		:schema="schema"
		:state="form"
		:map-to-guild-data="mapToGuildData"
		:aria-label="ts('guild_settings.verification.form_aria')"
		@error="onError"
	>
		<GuildModuleBanner
			icon="ic:round-verified-user"
			:title="ts('guild_settings.verification.title')"
			:hint="verdictHint"
			:on="form.verificationEnabled"
		>
			<ManaSwitch
				v-model="form.verificationEnabled"
				:aria-label="ts('guild_settings.verification.switch_aria')"
			/>
		</GuildModuleBanner>
	</GuildSettingsForm>

	<GuildVerificationConflict v-if="stagesModule.conflict.value" :stages-module="stagesModule" />
	<GuildVerificationBlockers v-if="state && state.blockers.length > 0" :state="state" />

	<ManaTabs v-model="tab" :items="tabs" :aria-label="ts('guild_settings.verification.tabs.aria')">
		<template #panel="{ item }">
			<div class="flex flex-col gap-5">
				<template v-if="item.id === 'stages'">
					<div
						v-if="isLoading"
						class="flex flex-col gap-4"
						role="status"
						:aria-label="ts('guild_settings.verification_stages.loading_aria')"
					>
						<USkeleton class="h-56 w-full rounded-lg" />
						<USkeleton class="h-32 w-full rounded-lg" />
					</div>
					<div v-else-if="hasFailed" class="jg-empty" role="alert">
						<p class="text-toned">
							{{ ts("guild_settings.verification_stages.load_failed") }}
						</p>
						<ManaButton variant="secondary" @click="refresh()">
							{{ ts("guild_settings.verification_stages.retry") }}
						</ManaButton>
					</div>
					<template v-else-if="state">
						<GuildVerificationStages :state="state" :stages-module="stagesModule" />
						<GuildVerificationMessage
							:channel-id="state.messageChannelId"
							:stages-module="stagesModule"
						/>
					</template>
					<GuildVerificationTrustCheck />
				</template>
				<template v-else-if="item.id === 'rules'">
					<GuildVerificationRules :can-hold="canHold" @changed="refresh()" />
					<GuildVerificationFlaggedRoles />
					<GuildVerificationNotices />
					<GuildVerificationAllowList />
				</template>
				<GuildVerificationQueue v-else v-model:filter="filter" :queue="queue" />
			</div>
		</template>
	</ManaTabs>
</template>

<script setup lang="ts">
import type { VerificationQueueFilter } from "#shared/utils/verification";
import { hasFlaggedStage, verificationVerdict } from "#shared/utils/verification-stages";

type VerificationTab = "stages" | "rules" | "queue";
/**
 * The Verification section: what a member who joins goes through. The switch
 * and what is blocked stay above the tabs, since they are the whole module's.
 * Stages holds the challenges and their message (written at once, against the
 * revision the page read) and the trust check, Rules what flags, kicks or bans
 * an account as it joins, Queue the members of this week.
 */
const { ts, tc } = useI18n();
const text = useVerificationStageText();
const { activeGuildId } = useActiveGuild();
const { originalGuildSettings } = useGuildSettings();

// The switch is a setting: what the banner says follows it as it is staged.
const {
	mapToGuildData,
	onError,
	schema,
	state: form,
} = useSettingsForm({ toggles: ["verificationEnabled"] });

const stagesModule = useVerificationStages(activeGuildId);
const { refresh, state, status } = stagesModule;

const isLoading = computed(
	() => (status.value === "idle" || status.value === "pending") && state.value === null,
);
const hasFailed = computed(() => status.value === "error" && state.value === null);

// The queue counts who waits for the badge and the tab, so the section owns it
// and hands it to the card that lists it.
const filter = ref<VerificationQueueFilter>("Waiting");
const queue = useVerificationQueue({ filter, guildId: activeGuildId });

// The blockers are worked out from the saved roles and log channel, which the
// save bar writes: once they change, what is blocked is read again.
watch(
	() => {
		const saved = originalGuildSettings.value;
		return [
			saved?.verificationLogChannel,
			saved?.verificationPendingRole,
			saved?.verificationVerifiedRole,
		].join();
	},
	() => {
		if (state.value !== null) {
			void refresh();
		}
	},
);

// Until the stages are read nothing says they hold nobody, and the server
// takes a rule that flags either way.
const canHold = computed(() => state.value === null || hasFlaggedStage(state.value.stages));

// A staged change lives in the draft of the save bar, not in the tab, so the
// tab that is not on screen is unmounted without losing it.
const tab = useState<VerificationTab>("app:verification-tab", () => "stages");
const tabs = computed(() => [
	{ id: "stages", label: ts("guild_settings.verification.tabs.stages") },
	{ id: "rules", label: ts("guild_settings.verification.tabs.rules") },
	{
		count: queue.waiting.value,
		id: "queue",
		label: ts("guild_settings.verification.tabs.queue"),
	},
]);

const verdictHint = computed(() =>
	state.value
		? verificationVerdictHint(
				verificationVerdict({ ...state.value, enabled: form.verificationEnabled === true }),
				text,
			)
		: "",
);
</script>

<style scoped>
@reference "@/assets/css/main.css";

/* The design system's soft badge: a blurple tint. */
.jg-badge {
	@apply inline-flex h-6.5 items-center rounded-full bg-primary/15 px-2.5 text-xs font-semibold text-primary tabular-nums theme-light:text-default;
}

.jg-empty {
	@apply flex flex-col items-center gap-2.5 rounded-[10px] px-6 py-8 text-center;
	border: 1px dashed var(--console-border);
}
</style>

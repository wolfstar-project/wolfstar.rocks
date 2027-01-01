<template>
	<DashboardPageHeader
		:title="ts('guild_settings.antiraid.title')"
		:description="ts('guild_settings.antiraid.subtitle')"
	>
		<DashboardNavBadge slug="antiraid" />
	</DashboardPageHeader>

	<GuildSettingsForm
		:schema="schema"
		:state="state"
		:map-to-guild-data="mapToGuildData"
		:aria-label="ts('guild_settings.antiraid.form_aria')"
		@error="onError"
	>
		<div class="flex flex-col gap-5">
			<GuildModuleBanner
				icon="ic:round-group-off"
				:title="ts('guild_settings.antiraid.title')"
				:hint="
					state.antiRaidEnabled
						? ts('guild_settings.antiraid.on_summary', {
								threshold: state.antiRaidThreshold,
								window: state.antiRaidWindow,
							})
						: ts('guild_settings.antiraid.off_summary')
				"
				:on="state.antiRaidEnabled"
			>
				<ManaSwitch
					v-model="state.antiRaidEnabled"
					:aria-label="ts('guild_settings.antiraid.switch_aria')"
				/>
			</GuildModuleBanner>

			<p class="text-[0.8125rem] text-muted">
				{{ ts("guild_settings.antiraid.manual_help") }}
			</p>

			<section class="console-card" :aria-labelledby="detectionHeadingId">
				<div class="ar-heading">
					<h2 :id="detectionHeadingId">
						{{ ts("guild_settings.antiraid.detection.title") }}
					</h2>
					<span class="ar-heading-rule" aria-hidden="true"></span>
				</div>

				<div class="ar-fields">
					<GuildSettingsNumberField
						v-model="state.antiRaidThreshold"
						name="antiRaidThreshold"
						:label="ts('guild_settings.antiraid.detection.threshold')"
						:description="ts('guild_settings.antiraid.detection.threshold_help')"
						:unit="ts('guild_settings.antiraid.units.members')"
					/>
					<GuildSettingsNumberField
						v-model="state.antiRaidWindow"
						name="antiRaidWindow"
						:label="ts('guild_settings.antiraid.detection.window')"
						:description="ts('guild_settings.antiraid.detection.window_help')"
						:unit="ts('guild_settings.antiraid.units.seconds')"
					/>
					<GuildSettingsNumberField
						v-model="state.antiRaidDuration"
						name="antiRaidDuration"
						:label="ts('guild_settings.antiraid.detection.duration')"
						:description="ts('guild_settings.antiraid.detection.duration_help')"
						:unit="ts('guild_settings.antiraid.units.seconds')"
					/>
				</div>
			</section>

			<section class="console-card" :aria-labelledby="alertsHeadingId">
				<div class="ar-heading">
					<h2 :id="alertsHeadingId">{{ ts("guild_settings.antiraid.alerts.title") }}</h2>
					<span class="ar-heading-rule" aria-hidden="true"></span>
				</div>

				<div class="mt-4 grid gap-4 @xl:grid-cols-2">
					<SelectChannel
						v-model="state.antiRaidLogChannel"
						layout="field"
						:guild="guildData"
						:label="ts('guild_settings.antiraid.alerts.log')"
						:tooltip-title="ts('guild_settings.antiraid.alerts.log_help')"
						:empty-label="ts('guild_settings.antiraid.alerts.not_logged')"
					/>
					<SelectRole
						v-model="state.antiRaidAlertRole"
						layout="field"
						:guild="guildData"
						:label="ts('guild_settings.antiraid.alerts.role')"
						:tooltip-title="ts('guild_settings.antiraid.alerts.role_help')"
						:empty-label="ts('guild_settings.antiraid.alerts.no_role')"
					/>
				</div>
			</section>

			<section class="console-card" :aria-labelledby="responseHeadingId">
				<div class="ar-heading">
					<h2 :id="responseHeadingId">
						{{ ts("guild_settings.antiraid.response.title") }}
					</h2>
					<span class="ar-heading-rule" aria-hidden="true"></span>
				</div>
				<p class="mt-1.5 text-[0.8125rem] text-muted">
					{{ ts("guild_settings.antiraid.response.help") }}
				</p>

				<div class="mt-3">
					<GuildSettingsToggleRow
						v-model="state.antiRaidKickMembers"
						name="antiRaidKickMembers"
						:title="ts('guild_settings.antiraid.response.kick')"
						:description="ts('guild_settings.antiraid.response.kick_help')"
					/>
					<GuildSettingsToggleRow
						v-model="state.antiRaidNativeBlock"
						name="antiRaidNativeBlock"
						:title="ts('guild_settings.antiraid.response.native_block')"
						:description="ts('guild_settings.antiraid.response.native_block_help')"
					/>
					<GuildSettingsToggleRow
						v-model="state.antiRaidRaiseVerification"
						name="antiRaidRaiseVerification"
						:title="ts('guild_settings.antiraid.response.raise_verification')"
						:description="
							ts('guild_settings.antiraid.response.raise_verification_help')
						"
					/>
					<GuildSettingsToggleRow
						v-model="state.antiRaidLockdown"
						name="antiRaidLockdown"
						:title="ts('guild_settings.antiraid.response.lockdown')"
						:description="ts('guild_settings.antiraid.response.lockdown_help')"
					/>
				</div>

				<div class="mt-4">
					<GuildSettingsNumberField
						v-model="state.antiRaidSlowmode"
						name="antiRaidSlowmode"
						:label="ts('guild_settings.antiraid.response.slowmode')"
						:description="ts('guild_settings.antiraid.response.slowmode_help')"
						:unit="ts('guild_settings.antiraid.units.seconds')"
					/>
				</div>

				<div
					v-if="needsFlaggedStage || needsLockdownChannels"
					class="mt-4 flex flex-col gap-3"
				>
					<UAlert
						v-if="needsFlaggedStage"
						color="warning"
						variant="subtle"
						icon="ic:round-warning-amber"
						:title="ts('guild_settings.antiraid.notices.verification_title')"
						:description="
							ts('guild_settings.antiraid.notices.verification_description')
						"
						:actions="[
							{
								label: ts('guild_settings.antiraid.notices.verification_action'),
								color: 'neutral',
								variant: 'outline',
								onClick: () => goToSection('verification'),
							},
						]"
					/>
					<UAlert
						v-if="needsLockdownChannels"
						color="warning"
						variant="subtle"
						icon="ic:round-warning-amber"
						:title="ts('guild_settings.antiraid.notices.channels_title')"
						:description="ts('guild_settings.antiraid.notices.channels_description')"
						:actions="[
							{
								label: ts('guild_settings.antiraid.notices.channels_action'),
								color: 'neutral',
								variant: 'outline',
								onClick: () => goToSection('moderation'),
							},
						]"
					/>
				</div>
			</section>
		</div>
	</GuildSettingsForm>
</template>

<script setup lang="ts">
import { hasFlaggedStage } from "#shared/utils/verification-stages";
/**
 * The Anti-Raid section: the module's switch, when a burst of joins is a raid,
 * where raid mode is reported, and what raid mode does to the server. Every
 * setting is staged with the save bar. Raid mode itself lives in the bot and
 * is started and ended in Discord with `/antiraid`.
 */
const { ts } = useI18n();
const { guildData } = useGuildData();
// Saved and staged, so a notice goes once its fix is staged in another section.
const { guildSettings } = useGuildSettings();
const { goToSection } = useDashboardNavigation();

const detectionHeadingId = useId();
const alertsHeadingId = useId();
const responseHeadingId = useId();

const { mapToGuildData, onError, schema, state } = useSettingsForm({
	numbers: ["antiRaidThreshold", "antiRaidWindow", "antiRaidDuration", "antiRaidSlowmode"],
	one: ["antiRaidLogChannel", "antiRaidAlertRole"],
	toggles: [
		"antiRaidEnabled",
		"antiRaidKickMembers",
		"antiRaidNativeBlock",
		"antiRaidLockdown",
		"antiRaidRaiseVerification",
	],
});

// Raid mode flags the members who join unless it kicks them, and the bot holds
// them only while the verification is on with a stage for the flagged members.
const { activeGuildId } = useActiveGuild();
const { state: verification } = useVerificationStages(activeGuildId);
const needsFlaggedStage = computed(
	() =>
		state.antiRaidEnabled &&
		!state.antiRaidKickMembers &&
		guildSettings.value !== undefined &&
		(!guildSettings.value.verificationEnabled ||
			(verification.value !== null && !hasFlaggedStage(verification.value.stages))),
);

// The lockdown and the slowmode act on the lockdown channels of Moderation.
const needsLockdownChannels = computed(
	() =>
		state.antiRaidEnabled &&
		(state.antiRaidLockdown || state.antiRaidSlowmode > 0) &&
		guildSettings.value !== undefined &&
		guildSettings.value.moderationLockdownChannels.length === 0,
);
</script>

<style scoped>
@reference "@/assets/css/main.css";

.ar-heading {
	@apply flex items-center gap-3;
}

.ar-heading h2 {
	@apply text-[1.0625rem] font-semibold whitespace-nowrap;
}

.ar-heading-rule {
	@apply h-px flex-1;
	background-color: var(--console-border);
}

.ar-fields {
	@apply mt-4 grid gap-4 @xl:grid-cols-3;
}
</style>

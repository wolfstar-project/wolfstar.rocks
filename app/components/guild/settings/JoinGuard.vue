<template>
	<DashboardPageHeader
		:title="ts('guild_settings.joinguard.title')"
		:description="ts('guild_settings.joinguard.subtitle')"
	>
		<span class="jg-badge">
			{{ tc("guild_settings.joinguard.stopped_badge", queue.counts.value.all) }}
		</span>
		<span class="jg-badge">
			{{ tc("guild_settings.joinguard.waiting_badge", queue.waiting.value) }}
		</span>
	</DashboardPageHeader>

	<GuildSettingsForm
		:schema="schema"
		:state="state"
		:map-to-guild-data="mapToGuildData"
		:aria-label="ts('guild_settings.joinguard.form_aria')"
		@error="onError"
	>
		<GuildModuleBanner
			icon="ic:round-verified-user"
			:title="ts('guild_settings.joinguard.title')"
			:hint="bannerHint"
			:on="state.joinGuardEnabled"
		>
			<ManaSwitch
				v-model="state.joinGuardEnabled"
				:aria-label="ts('guild_settings.joinguard.switch_aria')"
			/>
		</GuildModuleBanner>
	</GuildSettingsForm>

	<ManaTabs v-model="tab" :items="tabs" :aria-label="ts('guild_settings.joinguard.tabs.aria')">
		<template #panel="{ item }">
			<div class="flex flex-col gap-5">
				<template v-if="item.id === 'rules'">
					<GuildJoinguardRules />
					<GuildJoinguardNotices />
				</template>
				<template v-else-if="item.id === 'checkpoint'">
					<GuildJoinguardCheckpoint
						:posting="queue.postingButton.value"
						@post-button="postButton"
					/>
					<GuildJoinguardAllowList />
				</template>
				<GuildJoinguardQueue v-else v-model:filter="filter" :queue="queue" />
			</div>
		</template>
	</ManaTabs>
</template>

<script setup lang="ts">
import type { JoinGuardQueueFilter } from "#shared/utils/join-guard";
import type { JoinGuardActionResult } from "~/composables/useJoinGuardQueue";

type JoinGuardTab = "rules" | "checkpoint" | "queue";
/**
 * The Join Guard section: the module's switch, then three tabs. Rules holds
 * the rules (written at once) and the notices, Checkpoint the checkpoint and
 * the allow list (staged with the save bar), Queue the members it stopped this
 * week. The switch stays above the tabs, since it is the whole module's.
 */
const { ts, tc } = useI18n();
const toast = useToast();
const { activeGuildId } = useActiveGuild();
const { originalGuildSettings } = useGuildSettings();
const names = useJoinGuardNames();

const { mapToGuildData, onError, schema, state } = useSettingsForm({
	toggles: ["joinGuardEnabled"],
});

// The badges and the banner read this week's counts off the queue, so the
// section owns it and hands it to the card that lists it.
const filter = ref<JoinGuardQueueFilter>("Waiting");
const queue = useJoinGuardQueue({ filter, guildId: activeGuildId });

// A staged change lives in the draft of the save bar, not in the tab, so the
// tab that is not on screen is unmounted without losing it.
const tab = useState<JoinGuardTab>("app:joinguard-tab", () => "rules");
const tabs = computed(() => [
	{ id: "rules", label: ts("guild_settings.joinguard.tabs.rules") },
	{ id: "checkpoint", label: ts("guild_settings.joinguard.tabs.checkpoint") },
	{ count: queue.waiting.value, id: "queue", label: ts("guild_settings.joinguard.tabs.queue") },
]);

const bannerHint = computed(() =>
	state.joinGuardEnabled
		? ts("guild_settings.joinguard.on_summary", {
				stopped: tc("guild_settings.joinguard.members_stopped", queue.counts.value.all),
				waiting: queue.waiting.value,
			})
		: ts("guild_settings.joinguard.off_summary"),
);

function postedChannel(): string {
	const id = originalGuildSettings.value?.joinGuardCheckpointChannel;
	const name = id ? names.channel(id) : null;
	return name ? `#${name}` : ts("guild_settings.joinguard.checkpoint.the_channel");
}

const POST_REFUSAL_KEYS = {
	generic: "guild_settings.joinguard.requests.generic",
	invalid: "guild_settings.joinguard.requests.invalid",
	notWaiting: "guild_settings.joinguard.requests.generic",
	unknown: "guild_settings.joinguard.requests.generic",
} as const;

function postFailure(result: Exclude<JoinGuardActionResult, { state: "done" }>): string {
	switch (result.state) {
		case "failed":
			return ts("guild_settings.joinguard.requests.failed", {
				reason: ts(joinGuardFailureKey(result.error.code)),
			});
		case "timeout":
			return ts("guild_settings.joinguard.requests.timeout");
		case "unreachable":
			return ts("guild_settings.joinguard.requests.unreachable");
		default:
			return ts(POST_REFUSAL_KEYS[result.code]);
	}
}

async function postButton() {
	const result = await queue.postButton();
	if (result.state === "done") {
		toast.add({
			color: "success",
			description: ts("guild_settings.joinguard.checkpoint.posted_description"),
			icon: "heroicons:check-circle",
			title: ts("guild_settings.joinguard.checkpoint.posted_title", {
				channel: postedChannel(),
			}),
		});
		return;
	}
	toast.add({
		color: result.state === "timeout" ? "warning" : "error",
		description: postFailure(result),
		icon: "heroicons:x-circle",
		title: ts("guild_settings.joinguard.checkpoint.post_failed_title"),
	});
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

/* The design system's soft badge: a blurple tint, the count in monospace. */
.jg-badge {
	@apply inline-flex h-6.5 items-center rounded-full bg-primary/15 px-2.5 font-mono text-xs font-semibold text-primary theme-light:text-default;
}
</style>

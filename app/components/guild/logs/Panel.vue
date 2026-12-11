<template>
	<DashboardPageHeader
		:title="ts('guild_logs.page_title')"
		:description="ts('guild_logs.page_subtitle')"
	/>

	<!-- The theme draws the active tab's indicator 1px below the list (`-bottom-px`), over
	     its border. The list scrolls sideways, which makes `overflow-y` auto, so that pixel
	     was a scrollable overflow with a scrollbar of its own. The indicator sits on the
	     list's bottom edge and the list does not scroll vertically. -->
	<UTabs
		v-model="logsTab"
		:items="tabs"
		variant="link"
		:unmount-on-hide="false"
		class="w-full gap-0"
		:aria-label="ts('guild_logs.tabs_aria')"
		:ui="{
			list: 'no-scrollbar justify-start gap-1 overflow-x-auto overflow-y-hidden border-b border-(--home-border-subtle) p-0',
			indicator: 'bottom-0',
			trigger:
				'min-h-11 shrink-0 gap-2 px-3.5 text-[0.9375rem] font-normal data-[state=active]:font-bold data-[state=active]:text-highlighted',
			content: 'pt-4',
		}"
	>
		<template #trailing="{ item }">
			<span v-if="counts[item.value] !== null" class="font-mono text-[0.6875rem] text-muted">
				{{ counts[item.value] }}
			</span>
		</template>
		<template #content="{ item }">
			<GuildCasesPanel v-if="item.value === 'cases'" />
			<GuildLogsCommandLogTable v-else-if="item.value === 'commands'" />
			<GuildLogsDashboardActivityTable v-else-if="item.value === 'activity'" />
		</template>
	</UTabs>
</template>

<script setup lang="ts">
type LogsTab = "cases" | "commands" | "activity";

const LOGS_TABS: ReadonlySet<string> = new Set<LogsTab>(["cases", "commands", "activity"]);

const { ts } = useI18n();
const { logsTab } = useActiveGuild();

// A tab saved under a name that is gone (the moderation log and the warnings
// were one list of cases before they became Cases) opens on the first one.
watchEffect(() => {
	if (!LOGS_TABS.has(logsTab.value)) logsTab.value = "cases";
});
const { guildData } = useGuildData();

const tabs = computed<{ value: LogsTab; label: string }[]>(() => [
	{ value: "cases", label: ts("guild_cases.page_title") },
	{ value: "commands", label: ts("guild_logs.tab_commands") },
	{ value: "activity", label: ts("guild_logs.tab_activity") },
]);

// One entry is enough to learn how many each log holds: the count rides on
// every answer, and the tab that is open shares this request's cache key
// family with its own table.
const guildId = computed(() => guildData.value?.id);
const cases = useModerationLog({ guildId, limit: 1 });
const commands = useCommandLog({ guildId, limit: 1 });
const activity = useAuditLog({ guildId, limit: 1 });

function settled(source: { status: Ref<string>; total: Ref<number> }): number | null {
	return source.status.value === "success" ? source.total.value : null;
}

const counts = computed<Record<LogsTab, number | null>>(() => ({
	activity: settled(activity),
	cases: settled(cases),
	commands: settled(commands),
}));
</script>

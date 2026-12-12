<template>
	<DashboardPageHeader
		:title="ts('guild_settings.statistics.title')"
		:description="ts('guild_settings.statistics.description', { name: guildData?.name ?? '' })"
	>
		<div
			role="group"
			class="flex items-center gap-1"
			:aria-label="ts('guild_settings.statistics.window_aria')"
		>
			<ManaButton
				v-for="window in STATISTICS_WINDOWS"
				:key="window"
				:variant="window === days ? 'primary' : 'secondary'"
				size="sm"
				:aria-pressed="window === days"
				@click="days = window"
			>
				{{ tc("guild_settings.statistics.window", window) }}
			</ManaButton>
		</div>
	</DashboardPageHeader>

	<div
		v-if="!statistics && status !== 'error'"
		class="grid gap-4"
		role="status"
		:aria-label="ts('guild_settings.statistics.loading_aria')"
	>
		<USkeleton class="h-20 w-full rounded-lg" />
		<div class="grid gap-4 @3xl:grid-cols-2">
			<USkeleton class="h-56 w-full rounded-lg" />
			<USkeleton class="h-56 w-full rounded-lg" />
		</div>
	</div>

	<div
		v-else-if="!statistics"
		class="console-card flex flex-col items-center gap-3 py-10 text-center"
		role="alert"
	>
		<UIcon name="heroicons:exclamation-triangle" class="size-8 text-error" aria-hidden="true" />
		<p class="text-toned">{{ ts("guild_settings.statistics.load_failed") }}</p>
		<ManaButton variant="secondary" @click="refresh()">
			{{ ts("guild_settings.statistics.retry") }}
		</ManaButton>
	</div>

	<template v-else>
		<div class="@container">
			<dl
				class="grid grid-cols-2 gap-3 @xl:grid-cols-3 @4xl:grid-cols-5"
				:aria-label="ts('guild_settings.statistics.totals_aria', { count: days })"
			>
				<div v-for="stat in totals" :key="stat.label" class="stat-card">
					<dt class="truncate text-xs font-semibold text-toned">{{ stat.label }}</dt>
					<dd class="mt-1 font-mono text-xl font-bold tabular-nums">{{ stat.value }}</dd>
					<dd class="mt-0.5 min-h-4 text-xs text-muted">{{ stat.note }}</dd>
				</div>
			</dl>
		</div>

		<div class="grid gap-4 @3xl:grid-cols-2">
			<GuildStatisticsDailyChart
				:title="ts('guild_settings.statistics.cases_per_day')"
				:total="tc('guild_settings.statistics.cases_count', statistics.cases.total)"
				:summary="chartSummary(ts('guild_settings.statistics.cases_per_day'), caseDays)"
				:day-header="ts('guild_settings.statistics.day')"
				:count-header="ts('guild_settings.statistics.cases')"
				:days="caseDays"
				:values="days === 7"
				:format-count="formatCount"
			/>
			<GuildStatisticsDailyChart
				:title="ts('guild_settings.statistics.commands_per_day')"
				:total="tc('guild_settings.statistics.runs_count', statistics.commands.total)"
				:summary="
					chartSummary(ts('guild_settings.statistics.commands_per_day'), commandDays)
				"
				:day-header="ts('guild_settings.statistics.day')"
				:count-header="ts('guild_settings.statistics.runs')"
				:days="commandDays"
				:values="days === 7"
				:format-count="formatCount"
			/>
		</div>

		<div class="grid gap-4 @3xl:grid-cols-2">
			<section class="console-card" :aria-labelledby="typesHeadingId">
				<h3 :id="typesHeadingId" class="mb-3 text-base font-semibold">
					{{ ts("guild_settings.statistics.cases_by_type") }}
				</h3>
				<ol v-if="caseTypes.length > 0" class="flex flex-col gap-2.5">
					<li v-for="row in caseTypes" :key="row.key" class="rank-row">
						<span class="flex min-w-0 items-center gap-2">
							<UIcon
								:name="row.icon"
								class="size-4 shrink-0 text-muted"
								aria-hidden="true"
							/>
							<span class="truncate text-sm">{{ row.label }}</span>
						</span>
						<span class="font-mono text-sm tabular-nums">{{
							formatCount(row.count)
						}}</span>
						<span
							class="rank-bar"
							:style="{ '--share': row.share }"
							aria-hidden="true"
						></span>
					</li>
				</ol>
				<div v-else class="flex flex-col items-start gap-2">
					<p class="text-sm text-muted">
						{{ tc("guild_settings.statistics.no_cases", days) }}
					</p>
					<ManaButton variant="secondary" size="sm" @click="openLogs('cases')">
						{{ ts("guild_settings.statistics.open_cases") }}
					</ManaButton>
				</div>
			</section>

			<section class="console-card" :aria-labelledby="commandsHeadingId">
				<h3 :id="commandsHeadingId" class="mb-3 text-base font-semibold">
					{{ ts("guild_settings.statistics.top_commands") }}
				</h3>
				<ol v-if="topCommands.length > 0" class="flex flex-col gap-2.5">
					<li v-for="row in topCommands" :key="row.name" class="rank-row">
						<span class="min-w-0 truncate font-mono text-sm">/{{ row.name }}</span>
						<span class="text-right text-sm">
							<span class="font-mono tabular-nums">{{ formatCount(row.total) }}</span>
							<span v-if="row.failed > 0" class="ml-1.5 text-xs text-muted">
								{{ tc("guild_settings.statistics.failed_count", row.failed) }}
							</span>
						</span>
						<span
							class="rank-bar"
							:style="{ '--share': row.share }"
							aria-hidden="true"
						></span>
					</li>
				</ol>
				<div v-else class="flex flex-col items-start gap-2">
					<p class="text-sm text-muted">
						{{ tc("guild_settings.statistics.no_commands", days) }}
					</p>
					<ManaButton variant="secondary" size="sm" @click="openLogs('commands')">
						{{ ts("guild_settings.statistics.open_command_history") }}
					</ManaButton>
				</div>
			</section>
		</div>

		<p class="text-xs text-muted">
			{{ ts("guild_settings.statistics.source_note", { zone: statistics.timeZone }) }}
		</p>
	</template>
</template>

<script setup lang="ts">
import type { StatisticsWindow } from "#shared/utils/statistics";
import type { ActivityDay } from "~/utils/activity-chart";
import { STATISTICS_WINDOWS } from "#shared/utils/statistics";

const { ts, tc } = useI18n();
const { guildData } = useGuildData();
const { locale } = useAppLocale();
const { goToSection } = useDashboardNavigation();
const { logsTab } = useActiveGuild();

const days = ref<StatisticsWindow>(30);
const { statistics, status, refresh } = useGuildStatistics({
	guildId: () => guildData.value?.id,
	days,
});

const typesHeadingId = useId();
const commandsHeadingId = useId();

// A count is never fractional.
const countFormat = computed(
	() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 0 }),
);
const formatCount = (value: number) => countFormat.value.format(value);

const dayFormat = computed<"weekday" | "date">(() => (days.value === 7 ? "weekday" : "date"));
const caseDays = computed(() =>
	activityDays(statistics.value?.days ?? [], statistics.value?.cases.daily ?? [], {
		format: dayFormat.value,
		locale: locale.value,
	}),
);
const commandDays = computed(() =>
	activityDays(statistics.value?.days ?? [], statistics.value?.commands.daily ?? [], {
		format: dayFormat.value,
		locale: locale.value,
	}),
);

/** The chart's accessible name: its title and its busiest day, the table holds the rest. */
function chartSummary(title: string, chart: ReadonlyArray<ActivityDay>) {
	const busiest = chart.reduce<ActivityDay | null>(
		(top, day) => (day.count > (top?.count ?? 0) ? day : top),
		null,
	);
	return busiest
		? ts("guild_settings.statistics.chart_summary", {
				count: formatCount(busiest.count),
				day: busiest.label,
				title,
			})
		: ts("guild_settings.statistics.chart_summary_quiet", { title });
}

const totals = computed(() => {
	const value = statistics.value;
	if (!value) {
		return [];
	}
	const { commands } = value;
	const window = tc("guild_settings.statistics.last_days", days.value);
	return [
		{
			label: ts("guild_settings.statistics.cases"),
			note: window,
			value: formatCount(value.cases.total),
		},
		{
			label: ts("guild_settings.statistics.runs"),
			note: tc("guild_settings.statistics.failed_count", commands.failed),
			value: formatCount(commands.total),
		},
		{
			label: ts("guild_settings.statistics.reports"),
			note: window,
			value: formatCount(value.reports.total),
		},
		{
			label: ts("guild_settings.statistics.incidents"),
			note: window,
			value: formatCount(value.incidents.total),
		},
		// Only runs that recorded a time count: a window with none shows none.
		commands.latency
			? {
					label: ts("guild_settings.statistics.response_time"),
					note: ts("guild_settings.statistics.response_time_p95", {
						value: formatCount(commands.latency.p95),
					}),
					value: ts("guild_settings.statistics.milliseconds", {
						value: formatCount(commands.latency.median),
					}),
				}
			: null,
	].filter((stat) => stat !== null);
});

const caseTypes = computed(() => {
	const types = statistics.value?.cases.types ?? [];
	const busiest = Math.max(1, ...types.map((row) => row.count));
	return types.map((row) => {
		const key = moderationCaseTypeKey(row.type);
		const name = key ? ts(key) : ts("guild_logs.unknown");
		return {
			count: row.count,
			icon: moderationCaseTypeIcon(row.type),
			key: `${row.type}:${row.undo}`,
			label: row.undo ? ts("guild_logs.undo_action", { action: name }) : name,
			share: row.count / busiest,
		};
	});
});

const topCommands = computed(() => {
	const top = statistics.value?.commands.top ?? [];
	const busiest = Math.max(1, ...top.map((row) => row.total));
	return top.map(({ name, total, failed }) => ({ failed, name, share: total / busiest, total }));
});

function openLogs(tab: "cases" | "commands") {
	logsTab.value = tab;
	goToSection("logs");
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.stat-card {
	@apply min-w-0 rounded-[8px] px-3.5 py-3;
	background-color: var(--console-surface);
	border: 1px solid var(--home-border-subtle);
}

/* Name and count on one line, the share of the busiest row as a bar below. */
.rank-row {
	@apply grid items-center gap-x-3 gap-y-1;
	grid-template-columns: minmax(0, 1fr) auto;
}

.rank-bar {
	@apply col-span-2 h-1 rounded-full;
	width: calc(var(--share) * 100%);
	min-width: 0.25rem;
	background-color: color-mix(in srgb, var(--color-primary) 60%, transparent);
}
</style>

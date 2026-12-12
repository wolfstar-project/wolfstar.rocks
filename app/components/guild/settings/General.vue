<template>
	<header class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
		<div class="min-w-0">
			<h2 class="text-xl font-bold tracking-[0.01em]">
				{{ ts("guild_settings.general.overview_title") }}
			</h2>
			<p class="mt-1 text-[0.8125rem] leading-normal text-muted">
				{{
					ts("guild_settings.general.overview_subtitle", { name: guildData?.name ?? "" })
				}}
			</p>
		</div>
		<div class="flex shrink-0 items-center gap-1">
			<ManaButton
				variant="secondary"
				size="sm"
				@click="copyServerId"
				:icon="copied ? 'ic:round-check' : 'ic:round-content-copy'"
			>
				{{ copied ? ts("common.copied") : ts("guild_settings.general.copy_server_id") }}
			</ManaButton>
			<ManaButton
				variant="secondary"
				size="sm"
				to="https://discord.gg/gqAnRyUXG8"
				target="_blank"
				rel="noopener noreferrer"
				icon="ic:round-help-outline"
			>
				{{ ts("guild_settings.general.need_help") }}
			</ManaButton>
		</div>
	</header>

	<!-- Setup was skipped: it is offered again here, not in the admin's way. -->
	<div v-if="setupSkipped" role="status" class="setup-resume">
		<UIcon name="ic:round-star" class="size-5 shrink-0 text-primary" aria-hidden="true" />
		<div class="min-w-0 grow basis-55">
			<p class="text-sm font-bold">
				{{ ts("guild_settings.setup.resume_title", { name: guildData?.name ?? "" }) }}
			</p>
			<p class="mt-0.5 text-[0.8125rem] leading-normal text-toned">
				{{ ts("guild_settings.setup.resume_description") }}
			</p>
		</div>
		<ManaButton variant="primary" @click="startSetup">
			{{ ts("guild_settings.setup.resume_action") }}
		</ManaButton>
	</div>

	<!-- Seven stats fill every row: the members lead and take the cells the
	     others leave, until all seven fit side by side. The page's own width
	     decides, not the window's, since the sidebar takes its share. -->
	<div class="@container">
		<dl
			class="grid grid-cols-2 gap-3 @xl:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-7"
			:aria-label="ts('guild_settings.general.server_stats_aria')"
		>
			<div
				v-for="stat in serverStats"
				:key="stat.label"
				class="stat-card"
				:class="{ 'stat-card--placeholder': stat.placeholder }"
			>
				<dt class="truncate text-xs font-semibold text-toned">{{ stat.label }}</dt>
				<dd class="mt-1 font-mono text-xl font-bold tabular-nums">{{ stat.value }}</dd>
				<dd class="mt-0.5 min-h-4 text-xs" :class="stat.noteClass ?? 'text-muted'">
					{{ stat.note }}
				</dd>
			</div>
		</dl>
	</div>

	<div class="grid gap-4 @3xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
		<section class="console-card flex flex-col" :aria-labelledby="chartHeadingId">
			<div class="mb-4.5 flex items-baseline justify-between gap-3">
				<h3 :id="chartHeadingId" class="text-base font-semibold">
					{{ ts("guild_settings.general.mod_actions_title") }}
				</h3>
				<span class="font-mono text-xs text-muted tabular-nums">
					{{ ts("guild_settings.general.mod_actions_total", { count: moderationTotal }) }}
				</span>
			</div>
			<!-- The card stretches to its neighbour: the chart sits at the bottom, not the top. -->
			<div class="mt-auto">
				<UChart
					type="bar"
					class="activity-chart"
					:definition="chartDefinition"
					:height="chartHeight"
					:tooltip="false"
					:aria-label="chartAria"
				/>
				<ManaButton
					variant="secondary"
					size="sm"
					class="mt-3"
					icon="ic:round-insights"
					@click="goToSection('statistics')"
				>
					{{ ts("guild_settings.general.open_statistics") }}
				</ManaButton>
			</div>
		</section>

		<GuildModulesSummary />
	</div>

	<section class="console-card" :aria-labelledby="settingsHeadingId">
		<div class="flex items-center gap-3">
			<h3 :id="settingsHeadingId" class="text-[1.0625rem] font-semibold whitespace-nowrap">
				{{ ts("guild_settings.general.title") }}
			</h3>
			<span class="h-px flex-1 bg-base-content/15" aria-hidden="true"></span>
		</div>
		<GuildSettingsForm
			:schema="schema"
			:state="state"
			:map-to-guild-data="mapToGuildData"
			class="mt-4 grid grid-cols-1 gap-5 @xl:grid-cols-2"
			:aria-label="ts('guild_settings.general.form_aria')"
			@error="onError"
		>
			<UFormField :label="ts('guild_settings.general.language')" name="language">
				<template #description>
					<p id="language-description" class="text-[0.8125rem] text-muted">
						{{ ts("guild_settings.general.language_description") }}
					</p>
				</template>
				<SelectBase
					id="language"
					v-model="languageValue"
					:options="items"
					:clearable="false"
					:placeholder="ts('guild_settings.general.language_placeholder')"
					class="w-full"
					:aria-label="ts('guild_settings.general.language_aria')"
					aria-describedby="language-description"
				/>
				<template #error="{ error }">
					<p class="text-sm text-error">{{ error }}</p>
				</template>
			</UFormField>
			<UFormField :label="ts('guild_settings.general.time_zone')" name="timezone">
				<template #description>
					<p id="timezone-description" class="text-[0.8125rem] text-muted">
						{{ ts("guild_settings.general.time_zone_description") }}
					</p>
				</template>
				<SelectBase
					id="timezone"
					v-model="timeZoneValue"
					:options="timeZoneItems"
					:clearable="false"
					class="w-full"
					:aria-label="ts('guild_settings.general.time_zone')"
					aria-describedby="timezone-description timezone-now"
				/>
				<!-- No error slot here: Nuxt UI shows the help only while it has none. -->
				<template #help>
					<p id="timezone-now" class="text-[0.8125rem] text-muted">
						{{
							zoneTime
								? ts("guild_settings.general.time_zone_now", { time: zoneTime })
								: ""
						}}
					</p>
				</template>
			</UFormField>
			<UFormField :label="ts('guild_settings.general.time_format')" name="timeFormat">
				<template #description>
					<p id="timeformat-description" class="text-[0.8125rem] text-muted">
						{{ ts("guild_settings.general.time_format_description") }}
					</p>
				</template>
				<SelectBase
					id="timeFormat"
					v-model="timeFormatValue"
					:options="timeFormatItems"
					:clearable="false"
					class="w-full"
					:aria-label="ts('guild_settings.general.time_format')"
					aria-describedby="timeformat-description"
				/>
			</UFormField>
			<GuildSettingsToggleRow
				v-model="ephemeralResponses"
				name="ephemeralResponses"
				class="@xl:col-span-2"
				:title="ts('guild_settings.general.ephemeral_responses')"
				:description="ts('guild_settings.general.ephemeral_responses_description')"
			/>
		</GuildSettingsForm>
	</section>

	<GuildSettingsTransfer />

	<ActivitySection
		:title="ts('guild_settings.general.recent_activity')"
		:total="auditLogTotal"
		:status="auditLogStatus"
		:item-count="auditEntries.length"
		:empty-title="
			hasNoActivityEver
				? ts('guild_settings.general.no_activity_yet')
				: ts('guild_settings.general.no_activity')
		"
		:empty-description="
			hasNoActivityEver
				? ts('guild_settings.general.no_activity_yet_description')
				: ts('guild_settings.general.no_activity_description', { count: CHART_DAYS })
		"
		:empty-note="lastChangeNote"
		:refresh-label="ts('guild_logs.refresh_audit')"
		@refresh="refreshAuditLog()"
	>
		<div class="activity-table">
			<table :aria-label="ts('guild_settings.general.recent_activity')">
				<thead>
					<tr>
						<th scope="col">{{ ts("guild_logs.columns.date") }}</th>
						<th scope="col">{{ ts("guild_logs.columns.user") }}</th>
						<th scope="col">{{ ts("guild_logs.columns.action") }}</th>
					</tr>
				</thead>
				<tbody>
					<tr v-for="entry in auditEntries" :key="entry.id">
						<td class="activity-cell-date">
							<time
								class="font-mono text-xs whitespace-nowrap text-toned"
								:datetime="new Date(entry.timestamp).toISOString()"
								:title="new Date(entry.timestamp).toLocaleString(timeLocale)"
							>
								{{ formatActivityTime(entry.timestamp, now, timeLocale) }}
							</time>
						</td>
						<td class="activity-cell-user">
							<div class="flex min-w-0 items-center gap-2.5">
								<UAvatar
									v-bind="auditLogMemberAvatar(entry.member)"
									size="md"
									class="shrink-0"
								/>
								<div class="min-w-0">
									<p class="truncate text-sm font-semibold">
										{{ auditLogMemberName(entry.member) }}
									</p>
									<p class="truncate text-xs text-muted">
										@{{ entry.member.user?.username }}
									</p>
								</div>
							</div>
						</td>
						<td class="activity-cell-action">
							<div class="flex min-w-0 items-center gap-2.5">
								<span
									class="min-w-0 flex-auto text-[0.8125rem] leading-[1.45] text-toned"
								>
									<span
										v-for="(part, index) in auditLogActionParts(
											entry,
											auditResolver,
										)"
										:key="index"
										:class="{ 'activity-table-strong': part.strong }"
										>{{ part.text }}</span
									>
								</span>
								<GuildAuditChanges :entry :resolver="auditResolver" />
							</div>
						</td>
					</tr>
				</tbody>
			</table>
		</div>
	</ActivitySection>
</template>

<script lang="ts" setup>
import type { GuildData } from "#server/database";
import type { FormErrorEvent } from "@nuxt/ui";
import {
	GeneralSettingsSchema as schema,
	type GeneralSettingsSchemaType as Schema,
} from "#shared/schemas";
import { ChannelType } from "discord-api-types/v10";

const { languages } = defineProps<{
	languages: string[];
}>();

const { tc, ts } = useI18n();
const { guildSettings } = useGuildSettings();
const { guildData } = useGuildData();
const { skipped: setupSkipped, start: startSetup } = useGuildSetup();

const toast = useToast();

const { copy, copied } = useClipboard();

// The cases and commands of the last seven days are counted by the server,
// on the calendar days of the browser's zone.
const CHART_DAYS = 7;
const now = ref(new Date());
const { goToSection } = useDashboardNavigation();
const { statistics } = useGuildStatistics({ guildId: () => guildData.value?.id, days: CHART_DAYS });
// Local midnight of the first of the seven days: the window the server counts.
const activityFrom = computed(() => {
	const start = new Date(now.value.getFullYear(), now.value.getMonth(), now.value.getDate());
	start.setDate(start.getDate() - (CHART_DAYS - 1));
	return start.toISOString();
});

// Recent activity is the same seven days. When they were quiet, the newest
// entry of all says when the settings last changed, and who changed them.
const {
	entries: auditEntries,
	total: auditLogTotal,
	refresh: refreshAuditLog,
	status: auditLogStatus,
} = useAuditLog({
	guildId: () => guildData.value?.id,
	limit: 10,
	filters: computed(() => ({ from: activityFrom.value })),
});
// Channel and role ids in a change read as their names when the guild has them.
const auditResolver = computed(() => ({
	channels: new Map((guildData.value?.channels ?? []).map((item) => [item.id, item])),
	roles: new Map((guildData.value?.roles ?? []).map((item) => [item.id, item])),
}));
const { entries: latestAuditEntries, status: latestAuditStatus } = useAuditLog({
	guildId: () => guildData.value?.id,
	limit: 1,
});

const moderationTotal = computed(() => statistics.value?.cases.total ?? 0);
// Only the count is read: one report is the smallest page the route serves.
const { total: openReportTotal } = useReports({
	guildId: () => guildData.value?.id,
	limit: 1,
	status: "Open",
});

const commandTotal = computed(() => statistics.value?.commands.total ?? 0);

const { locale, timeLocale } = useAppLocale();
const chartDays = computed(() =>
	activityDays(statistics.value?.days ?? [], statistics.value?.cases.daily ?? [], {
		format: "weekday",
		locale: locale.value,
	}),
);

// A count of actions is never fractional.
const countFormat = computed(
	() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 0 }),
);
const formatCount = (value: number) => countFormat.value.format(value);

// The mockup's plot at each width: phone, foldable, tablet, desktop.
const chartHeight = computed(() => {
	if (breakpoints.smaller("sm").value) return 120;
	if (breakpoints.smaller("md").value) return 130;
	if (breakpoints.smaller("lg").value) return 160;
	return 180;
});

const chartDefinition = computed(() => activityChart(chartDays.value, formatCount));

// A server nobody has changed yet reads differently from a quiet week.
const hasNoActivityEver = computed(
	() => latestAuditStatus.value === "success" && latestAuditEntries.value.length === 0,
);

const lastChangeNote = computed(() => {
	const latest = latestAuditEntries.value[0];
	if (!latest) return undefined;
	return ts("guild_settings.general.last_change", {
		name: auditLogMemberName(latest.member),
		when: formatDaysAgo(latest.timestamp, now.value, locale.value),
	});
});

const chartAria = computed(() =>
	ts("guild_settings.general.mod_actions_aria", {
		days: chartDays.value.map((day) => `${day.label} ${day.count}`).join(", "),
	}),
);

const chartHeadingId = useId();
const settingsHeadingId = useId();

const STAT_PLACEHOLDER = "—";

const channelCounts = computed(() => {
	const channels = guildData.value?.channels ?? [];
	return {
		categories: channels.filter((c) => c.type === ChannelType.GuildCategory).length,
		total: channels.filter((c) => c.type !== ChannelType.GuildCategory).length,
	};
});

const serverStats = computed(() => {
	const guild = guildData.value;
	const online = guild?.approximatePresenceCount ?? 0;
	return [
		{
			label: ts("guild_settings.general.stat_members"),
			note: online > 0 ? ts("guild_settings.general.stat_online", { count: online }) : "",
			// The success green is too light to read on a white card.
			noteClass: "text-toned theme-dark:text-success",
			value: (guild?.approximateMemberCount ?? 0).toLocaleString(),
		},
		{
			label: ts("guild_settings.general.stat_cases"),
			note: ts("guild_settings.general.stat_last_days", { count: CHART_DAYS }),
			value: moderationTotal.value.toLocaleString(),
		},
		// Not counted anywhere the dashboard can read yet.
		{
			label: ts("dashboard.coming_soon.stat_automod_hits"),
			note: ts("dashboard.coming_soon.badge"),
			placeholder: true,
			value: STAT_PLACEHOLDER,
		},
		{
			label: ts("guild_settings.general.stat_open_reports"),
			note: ts("guild_settings.general.stat_open_reports_note"),
			value: openReportTotal.value.toLocaleString(),
		},
		{
			label: ts("guild_settings.general.stat_commands"),
			note: ts("guild_settings.general.stat_last_days", { count: CHART_DAYS }),
			value: commandTotal.value.toLocaleString(),
		},
		{
			label: ts("guild_settings.general.stat_channels"),
			note: tc("guild_settings.general.stat_categories_note", channelCounts.value.categories),
			value: channelCounts.value.total.toLocaleString(),
		},
		{
			label: ts("guild_settings.general.stat_roles"),
			note: "",
			value: (guild?.roles.length ?? 0).toLocaleString(),
		},
	];
});

function copyServerId() {
	const id = guildData.value?.id;
	if (id) {
		copy(id, {
			title: ts("guild_settings.general.server_id_copied_title"),
			description: ts("guild_settings.general.server_id_copied_description"),
			icon: "heroicons:check",
			color: "success",
		});
	}
}

const items = computed(() => guildLanguageOptions(languages));

const state = reactive<Schema>({
	language: (() => {
		const currentLangKey = guildSettings.value!.language;
		const mapping = mapLanguageKeysToNames(currentLangKey);
		return {
			label: mapping[1] ?? mapping[0],
			value: currentLangKey,
		};
	})(),
	timezone: guildSettings.value?.timezone ?? DEFAULT_TIME_ZONE,
	timeFormat: guildSettings.value?.timeFormat ?? DEFAULT_TIME_FORMAT,
	ephemeralResponses: guildSettings.value?.ephemeralResponses ?? false,
});

// Each style shows today as the bot would write it. The minute is not kept
// current: the example only has to show the shape.
const timeFormatItems = computed(() =>
	timeFormatOptions((key) => ts(key), new Date(), timeLocale.value),
);
const timeFormatValue = computed<string | string[] | null>({
	get: () => state.timeFormat ?? DEFAULT_TIME_FORMAT,
	set: (value) => {
		if (typeof value === "string" && value !== "") state.timeFormat = value;
	},
});
const ephemeralResponses = computed({
	get: () => state.ephemeralResponses ?? false,
	set: (value: boolean) => {
		state.ephemeralResponses = value;
	},
});

// The offsets are read once: a zone changes its offset twice a year at most.
const timeZoneItems = timeZoneOptions(new Date());
const timeZoneValue = computed<string | string[] | null>({
	get: () => state.timezone ?? DEFAULT_TIME_ZONE,
	set: (value) => {
		if (typeof value === "string" && value !== "") state.timezone = value;
	},
});

// The clock of the chosen zone, so a wrong pick shows at a glance.
const clock = useNow({ scheduler: (cb) => useIntervalFn(cb, 30_000) });
const zoneTime = computed(() =>
	timeInZone(state.timezone ?? DEFAULT_TIME_ZONE, clock.value, timeLocale.value),
);

// The form keeps the chosen option; the select works with its tag.
const languageValue = computed<string | string[] | null>({
	get: () => state.language?.value ?? null,
	set: (value) => {
		const option = items.value.find((item) => item.value === value);
		if (option) state.language = { label: option.label, value: option.value };
	},
});

function mapToGuildData(formState: Schema): Partial<GuildData> {
	const changes: Partial<GuildData> = {};

	if (formState.language) {
		changes.language = formState.language.value;
	}
	if (formState.timezone) {
		changes.timezone = formState.timezone;
	}
	if (formState.timeFormat) {
		changes.timeFormat = formState.timeFormat;
	}
	if (formState.ephemeralResponses !== undefined) {
		changes.ephemeralResponses = formState.ephemeralResponses;
	}

	return changes;
}

async function onError(event: FormErrorEvent) {
	const element =
		event.errors[0] && event.errors[0].id ? document.getElementById(event.errors[0].id) : null;
	element?.scrollIntoView({ behavior: "smooth", block: "center" });
	const errorMessage = event.errors[0]?.message;
	toast.add({
		color: "error",
		description: ts("guild_settings.general.save_failed_message", {
			message: errorMessage ?? ts("guild_settings.please_try_again"),
		}),
		icon: "heroicons:x-circle",
		title: ts("guild_settings.save_failed"),
	});
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

/* The days under the bars and the counts over them, as the mockup sets them. */
.activity-chart :deep(text) {
	font-family: var(--font-mono);
	font-size: 0.6875rem;
}

.setup-resume {
	@apply flex flex-wrap items-center gap-3 rounded-[10px] px-3.5 py-3;
	background-color: color-mix(in oklab, var(--color-primary) 12%, transparent);
	border: 1px solid var(--color-primary);
}

.stat-card--placeholder {
	border-style: dashed;
	color: var(--ui-text-muted);
}

.stat-card {
	@apply min-w-0 rounded-[8px] px-3.5 py-3;
	background-color: var(--console-surface);
	border: 1px solid var(--home-border-subtle);
}

/* The lead stat: two cells of two or four columns, the whole row of three. */
.stat-card:first-child {
	@apply col-span-2 @xl:col-span-3 @3xl:col-span-2 @5xl:col-span-1;
}

/* Radii are spelled in pixels: this app's `rounded-lg` is 16px, twice the
   design's 8px.
   Date, user, action: a fixed first column and a 2:3 split of the rest. On
   narrow screens the table scrolls sideways instead of crushing the columns.
   Under 40rem of width (the table's own, not the window's) it stops being a
   table: each row becomes a card, the person and the time on top and the
   change below, wrapping however long its ids are. */
.activity-table {
	@apply overflow-x-auto rounded-[8px];
	border: 1px solid var(--console-border);
	container-type: inline-size;
}

.activity-table table {
	@apply w-full min-w-140 table-fixed border-collapse text-left;
}

.activity-table th {
	@apply px-3.5 py-2 text-[0.6875rem] font-bold tracking-[0.06em] text-muted uppercase;
	background-color: var(--console-active);
}

.activity-table th:first-child {
	width: 9.375rem;
}

.activity-table th:nth-child(2) {
	width: calc((100% - 9.375rem) * 0.4);
}

.activity-table td {
	@apply px-3.5 py-2.5 align-middle;
	border-top: 1px solid var(--home-border-subtle);
}

.activity-table-strong {
	@apply font-semibold text-primary theme-light:text-default;
}

@container (max-width: 39.999rem) {
	.activity-table table {
		@apply block min-w-0;
	}

	/* Kept for screen readers; the card layout labels itself. */
	.activity-table thead {
		@apply sr-only;
	}

	.activity-table tbody {
		@apply block;
	}

	.activity-table tr {
		@apply grid gap-x-3 gap-y-2 px-3.5 py-3;
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-areas:
			"user date"
			"action action";
		border-top: 1px solid var(--home-border-subtle);
	}

	.activity-table tbody tr:first-child {
		border-top: 0;
	}

	.activity-table td {
		@apply block min-w-0 p-0;
		border-top: 0;
	}

	.activity-cell-user {
		grid-area: user;
	}

	.activity-cell-date {
		grid-area: date;
		@apply self-start pt-0.5;
	}

	.activity-cell-action {
		grid-area: action;
		overflow-wrap: anywhere;
	}
}
</style>

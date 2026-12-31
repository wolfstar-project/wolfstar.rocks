<template>
	<!-- A failed read is said, not drawn as a queue with no report. -->
	<UAlert
		v-if="status === 'error' && entries.length === 0"
		color="error"
		variant="subtle"
		icon="ic:round-error-outline"
		:title="ts('guild_settings.reports.queue.load_failed')"
		:actions="[{ label: ts('guild_settings.reports.queue.retry'), onClick: () => refresh() }]"
	/>

	<GuildLogsShell
		v-else
		v-model:search="query"
		v-model:page="page"
		:status="shellStatus"
		:total="total"
		:shown="rows.length"
		:page-size="QUEUE_LIMIT"
		:refresh-label="ts('guild_settings.reports.queue.refresh')"
		:search-placeholder="ts('guild_settings.reports.queue.search_placeholder')"
		:search-label="ts('guild_settings.reports.queue.search_aria')"
		empty-icon="ic:round-flag"
		:empty-title="emptyTitle"
		:empty-description="emptyDescription"
		@refresh="refresh()"
	>
		<template #filter>
			<ManaButton
				variant="secondary"
				class="h-10 rounded-[6px]"
				icon="ic:round-filter-list"
				:aria-expanded="filtersOpen"
				aria-controls="reports-filters"
				@click="filtersOpen = !filtersOpen"
			>
				{{ ts("guild_cases.filters.button") }}
				<span v-if="activeFilters.length > 0" class="text-xs text-muted tabular-nums">
					{{ activeFilters.length }}
				</span>
			</ManaButton>
		</template>

		<template #below-toolbar>
			<div v-if="filtersOpen" id="reports-filters" class="reports-filters">
				<ManaTextInput
					v-model="memberIdInput"
					:label="ts('guild_settings.reports.queue.filters.member')"
					:placeholder="ts('guild_cases.filters.id_placeholder')"
					:error-message="memberIdError"
					clearable
				/>
				<ManaField :label="ts('guild_settings.reports.queue.filters.status')">
					<ManaSelect v-model="selected" :items="statusItems" />
				</ManaField>
				<ManaField :label="ts('guild_settings.reports.queue.filters.kind')">
					<ManaSelect v-model="selectedKind" :items="kindItems" />
				</ManaField>
			</div>

			<ul v-if="activeFilters.length > 0" class="flex flex-wrap items-center gap-2">
				<li v-for="chip in activeFilters" :key="chip.key">
					<ManaButton
						variant="secondary"
						size="sm"
						class="h-8 rounded-[6px]"
						:aria-label="ts('guild_logs.remove_filter', { filter: chip.label })"
						icon="ic:round-close"
						icon-position="end"
						@click="clearFilter(chip.key)"
					>
						{{ chip.label }}
					</ManaButton>
				</li>
			</ul>
		</template>

		<UTable
			data-sentry-mask
			:data="rows"
			:columns="columns"
			:aria-label="ts('guild_settings.reports.queue.table_aria')"
			:style="{ '--logs-min-width': '64rem' }"
			:ui="LOGS_TABLE_UI"
			:meta="{ class: { tr: 'cursor-pointer' } }"
			@click="openFromRow"
		/>

		<ul
			data-sentry-mask
			class="logs-table md:hidden"
			:aria-label="ts('guild_settings.reports.queue.table_aria')"
		>
			<li
				v-for="row in rows"
				:key="row.id"
				class="logs-card report-row"
				@click="openFromCard(row.id, $event)"
			>
				<div class="logs-line">
					<button
						type="button"
						class="logs-case report-open"
						aria-haspopup="dialog"
						:aria-label="
							ts('guild_settings.reports.queue.details_open', { id: row.id })
						"
					>
						#{{ row.id }}
					</button>
					<div class="logs-member">
						<UAvatar v-bind="row.avatar" size="xs" class="shrink-0" />
						<span class="truncate text-sm font-semibold">{{ row.target }}</span>
					</div>
					<span class="grow"></span>
					<GuildLogsPill :tone="row.tone">{{ row.statusLabel }}</GuildLogsPill>
				</div>
				<span class="block text-[0.8125rem] leading-[1.45] text-toned">{{
					row.reason
				}}</span>
				<div class="logs-line">
					<span v-if="row.moderator" class="truncate text-xs text-muted">
						{{ ts("guild_logs.by_moderator", { name: row.moderator }) }}
					</span>
					<span class="grow"></span>
					<time class="logs-figure" :datetime="row.datetime" :title="row.fullDate">
						{{ row.at }}
					</time>
				</div>
			</li>
		</ul>
	</GuildLogsShell>

	<GuildReportsDetail
		v-model:open="detailOpen"
		:report="detailReport"
		@close-auto-focus="returnFocus"
		@filter-member="filterMember"
		@review="(mode) => detailReport && openReview(detailReport.id, mode)"
	/>

	<GuildReportsReviewDialog
		v-model:open="reviewOpen"
		:report="reviewReport"
		:mode="reviewMode"
		@closed="onReportClosed"
	/>
</template>

<script setup lang="ts">
import type { ReportEntry, ReportReviewOutcome, ReportStatus } from "#shared/types/report";
import type { ReportAction } from "#shared/utils/report-review";
import type { TableColumn } from "@nuxt/ui";
import type { GuildMemberFlags } from "discord-api-types/v10";
import { REPORT_KINDS, REPORT_STATUSES } from "#shared/schemas";
import { isSnowflake } from "#shared/utils/snowflake";

/**
 * The member reports of the open server, newest first, with a filter for each
 * status. A report opens in a panel at the side, where an open one is actioned
 * or dismissed, as it is from Discord.
 */
const { ts } = useI18n();
const { timeLocale } = useAppLocale();
const { guildData } = useGuildData();

const QUEUE_LIMIT = LOGS_PAGE_SIZE;

const selected = ref<ReportStatus | "all">("Open");
// Each status has its own pages: a change of status starts at the first.
const page = ref(1);
watch(selected, () => {
	page.value = 1;
});

// The filters panel: the status above, the kind of report, and the reported
// member, whose ID is only sent once it is a whole one.
const filtersOpen = ref(false);
const selectedKind = ref<ReportKind | "all">("all");
const memberIdInput = ref("");
const memberId = computed(() => {
	const text = memberIdInput.value.trim();
	return isSnowflake(text) ? text : undefined;
});
const memberIdError = computed(() => {
	const text = memberIdInput.value.trim();
	return text !== "" && !isSnowflake(text) ? ts("guild_cases.filters.id_invalid") : undefined;
});
watch([selectedKind, memberId], () => {
	page.value = 1;
});

// What is typed is asked of the server a moment after the last key, and a new
// search starts at the first page like a new status does.
const query = ref("");
const debouncedQuery = refDebounced(query, 300);
watch(debouncedQuery, () => {
	page.value = 1;
});

const { entries, total, status, refresh, patchEntries } = useReports({
	guildId: () => guildData.value?.id,
	limit: QUEUE_LIMIT,
	offset: () => (page.value - 1) * QUEUE_LIMIT,
	status: () => (selected.value === "all" ? undefined : selected.value),
	q: () => debouncedQuery.value.trim() || undefined,
	targetId: memberId,
	kind: () => (selectedKind.value === "all" ? undefined : selectedKind.value),
});

// The report the side panel shows. It stays set while the panel closes, so
// its content does not empty out during the transition.
const detailReport = ref<ReportEntry | null>(null);
const detailOpen = ref(false);
// Opened by code rather than through a trigger, the panel has nothing to give
// focus back to on its own: the button that opened it is kept for that.
let opener: HTMLElement | null = null;
function openDetail(id: string, event: Event) {
	const report = entries.value.find((entry) => entry.id === id);
	if (!report) {
		return;
	}
	const row = event.currentTarget as HTMLElement | null;
	opener = row?.querySelector<HTMLElement>(".report-open") ?? row;
	detailReport.value = report;
	detailOpen.value = true;
}

function returnFocus(event: Event) {
	event.preventDefault();
	if (opener?.isConnected) {
		opener.focus();
	}
}

// A drag over the reason to copy it ends in a click on the row: it selects, it
// does not open.
function hasTextSelectionIn(row: Element | null) {
	const selection = window.getSelection();
	return Boolean(row && selection && !selection.isCollapsed && selection.containsNode(row, true));
}

function openFromCard(id: string, event: MouseEvent) {
	const onNumber = (event.target as Element | null)?.closest(".report-open");
	if (onNumber || !hasTextSelectionIn(event.currentTarget as Element)) {
		openDetail(id, event);
	}
}

// The row is not a tab stop: the number in it stays the one control a keyboard
// reaches, and a click anywhere else in the row clicks it.
function openFromRow(event: MouseEvent) {
	const target = event.target as Element | null;
	if (!target || target.closest("a, button, input, label, select, textarea")) {
		return;
	}
	const row = target.closest("tbody tr");
	if (hasTextSelectionIn(row)) {
		return;
	}
	row?.querySelector<HTMLElement>(".report-open")?.click();
}

// The report the review dialog is about. It stays set while the dialog
// closes, so its content does not empty out during the transition.
const reviewReport = ref<ReportEntry | null>(null);
const reviewMode = ref<"action" | "dismiss">("action");
const reviewOpen = ref(false);
function openReview(id: string, mode: "action" | "dismiss") {
	const report = entries.value.find((entry) => entry.id === id);
	if (!report) {
		return;
	}
	reviewReport.value = report;
	reviewMode.value = mode;
	// The dialog takes the place of the panel: one layer at a time.
	detailOpen.value = false;
	reviewOpen.value = true;
}

// Lists the reports about one member: the panel closes on the filtered queue.
function filterMember(targetId: string) {
	memberIdInput.value = targetId;
	selected.value = "all";
	filtersOpen.value = true;
	detailOpen.value = false;
}

// The signed-in moderator, who closes a report from here: the row shows them
// at once, as the list is read again only after its cache expires.
const { user: authUser } = useUserSession();
const { user: discordUser } = useUser(authUser);
function signedInModerator(): Pick<ReportEntry, "moderatorId" | "moderatorMember"> {
	const user = discordUser.value;
	if (!user) {
		return { moderatorId: null, moderatorMember: null };
	}
	const flags = 0 as GuildMemberFlags;
	return {
		moderatorId: user.id,
		moderatorMember: { deaf: false, flags, joined_at: "", mute: false, roles: [], user },
	};
}

const toast = useToast();
// A closed report shows its new state at once, and leaves a filter on open reports.
function onReportClosed(
	report: ReportEntry,
	outcome: ReportReviewOutcome,
	action: ReportAction | null,
) {
	const closed: ReportEntry = {
		...report,
		action,
		caseId: outcome.caseId,
		closedAt: new Date().toISOString(),
		...signedInModerator(),
		status: action === null ? "Dismissed" : "Actioned",
	};
	if (detailReport.value?.id === report.id) {
		detailReport.value = closed;
	}
	patchEntries((current) =>
		selected.value === "Open"
			? current.filter((entry) => entry.id !== report.id)
			: current.map((entry) => (entry.id === report.id ? closed : entry)),
	);
	const done =
		action === null
			? ts("guild_settings.reports.queue.review.done_dismiss", { id: report.id })
			: outcome.caseId === null
				? ts("guild_settings.reports.queue.review.done_action_no_case", { id: report.id })
				: ts("guild_settings.reports.queue.review.done_action", {
						case: outcome.caseId,
						id: report.id,
					});
	toast.add({
		color: outcome.warnings.length > 0 ? "warning" : "success",
		description:
			outcome.warnings.length > 0
				? [ts("guild_settings.reports.queue.review.warnings"), ...outcome.warnings].join(
						"\n",
					)
				: undefined,
		icon: outcome.warnings.length > 0 ? "heroicons:exclamation-triangle" : "heroicons:check",
		title: done,
	});
}

// Reports closed in Discord meanwhile can leave fewer pages than the one
// shown, whose pager is then gone: the last page there is is shown instead.
watch(
	() => [total.value, status.value] as const,
	([count, current]) => {
		if (current !== "success") {
			return;
		}
		const last = Math.max(1, Math.ceil(count / QUEUE_LIMIT));
		if (page.value > last) {
			page.value = last;
		}
	},
);

const statusItems = computed(() => [
	{ label: ts("guild_settings.reports.queue.status.all"), value: "all" as const },
	...REPORT_STATUSES.map((value) => ({ label: ts(REPORT_STATUS_LABEL_KEYS[value]), value })),
]);

// A first load, or a change of filter, draws the table's skeleton, so rows of
// the last status never pass for this one; a refresh behind rows kept from
// the last visit leaves them on screen.
const switchingFilter = ref(false);
watch([selected, debouncedQuery, selectedKind, memberId], () => {
	switchingFilter.value = true;
});
watch(status, (current) => {
	if (current === "success" || current === "error") {
		switchingFilter.value = false;
	}
});
const isLoading = computed(
	() =>
		(switchingFilter.value && status.value === "pending") ||
		((status.value === "pending" || status.value === "idle") && entries.value.length === 0),
);

const KIND_LABEL_KEYS = {
	member: "guild_settings.reports.queue.kind.member",
	message: "guild_settings.reports.queue.kind.message",
} as const satisfies Record<ReportKind, string>;

const kindItems = computed(() => [
	{ label: ts("guild_settings.reports.queue.kind.all"), value: "all" as const },
	...REPORT_KINDS.map((value) => ({ label: ts(KIND_LABEL_KEYS[value]), value })),
]);

type FilterKey = "status" | "kind" | "member";

/** Every filter that narrows the list, one removable chip each. */
const activeFilters = computed(() => {
	const chips: Array<{ key: FilterKey; label: string }> = [];
	if (selected.value !== "all") {
		chips.push({ key: "status", label: ts(REPORT_STATUS_LABEL_KEYS[selected.value]) });
	}
	if (selectedKind.value !== "all") {
		chips.push({ key: "kind", label: ts(KIND_LABEL_KEYS[selectedKind.value]) });
	}
	if (memberId.value) {
		chips.push({
			key: "member",
			label: ts("guild_logs.filter_member", { name: memberId.value }),
		});
	}
	return chips;
});

function clearFilter(key: FilterKey) {
	if (key === "status") {
		selected.value = "all";
	} else if (key === "kind") {
		selectedKind.value = "all";
	} else {
		memberIdInput.value = "";
	}
}

// The shell draws its skeleton while it has no row and the status is not settled.
const shellStatus = computed(() => (isLoading.value ? "pending" : status.value));

const now = new Date();
const rows = computed(() =>
	(isLoading.value ? [] : entries.value).map((report) => {
		const filed = new Date(report.createdAt);
		const target = reportTargetName(report.targetTag);
		return {
			at: formatActivityTime(filed, now, timeLocale.value),
			avatar: { alt: target.slice(1) },
			datetime: filed.toISOString(),
			fullDate: filed.toLocaleString(timeLocale.value),
			id: report.id,
			reason: report.reason,
			statusLabel: ts(REPORT_STATUS_LABEL_KEYS[report.status]),
			target,
			targetId: report.targetId,
			moderator: report.moderatorMember ? auditLogMemberName(report.moderatorMember) : null,
			moderatorAvatar: auditLogMemberAvatar(report.moderatorMember),
			moderatorId: report.moderatorId ?? "",
			tone: REPORT_STATUS_TONES[report.status],
		};
	}),
);

type Row = (typeof rows.value)[number];

const UAvatar = resolveComponent("UAvatar");
const GuildLogsPill = resolveComponent("GuildLogsPill");

const columns = computed<Array<TableColumn<Row>>>(() => [
	{
		accessorKey: "id",
		header: "#",
		meta: logsColumnWidth("w-24"),
		cell: ({ row }) =>
			h(
				"button",
				{
					"type": "button",
					"class": "logs-case report-open",
					"aria-haspopup": "dialog",
					"aria-label": ts("guild_settings.reports.queue.details_open", {
						id: row.original.id,
					}),
					"onClick": (event: Event) => openDetail(row.original.id, event),
				},
				`#${row.original.id}`,
			),
	},
	{
		accessorKey: "target",
		header: ts("guild_settings.reports.queue.columns.target"),
		cell: ({ row }) =>
			h("div", { class: "logs-member" }, [
				h(UAvatar, { ...row.original.avatar, class: "shrink-0", size: "xs" }),
				h("div", { class: "min-w-0" }, [
					h(
						"p",
						{ class: "truncate text-sm font-semibold text-highlighted" },
						row.original.target,
					),
					h(
						"p",
						{ class: "truncate font-mono text-[0.6875rem] text-muted" },
						row.original.targetId,
					),
				]),
			]),
	},
	{
		accessorKey: "reason",
		header: ts("guild_settings.reports.queue.columns.reason"),
		meta: logsColumnWidth("w-[24%]"),
		cell: ({ row }) =>
			h("span", { class: "block truncate", title: row.original.reason }, row.original.reason),
	},
	{
		accessorKey: "at",
		header: ts("guild_settings.reports.queue.columns.filed"),
		meta: logsColumnWidth("w-38"),
		cell: ({ row }) =>
			h(
				"time",
				{
					class: "logs-figure",
					datetime: row.original.datetime,
					title: row.original.fullDate,
				},
				row.original.at,
			),
	},
	{
		accessorKey: "moderator",
		header: ts("guild_settings.reports.queue.columns.moderator"),
		cell: ({ row }) =>
			row.original.moderator === null
				? h("span", { class: "text-muted" }, "–")
				: h("div", { class: "logs-member" }, [
						h(UAvatar, {
							...row.original.moderatorAvatar,
							class: "shrink-0",
							size: "xs",
						}),
						h("div", { class: "min-w-0" }, [
							h(
								"p",
								{ class: "truncate text-sm text-highlighted" },
								row.original.moderator,
							),
							h(
								"p",
								{ class: "truncate font-mono text-[0.6875rem] text-muted" },
								row.original.moderatorId,
							),
						]),
					]),
	},
	{
		accessorKey: "statusLabel",
		header: ts("guild_settings.reports.queue.columns.status"),
		meta: logsColumnWidth("w-28"),
		cell: ({ row }) =>
			h(GuildLogsPill, { tone: row.original.tone }, () => row.original.statusLabel),
	},
]);

// A search or a filter beyond the status that finds nothing says so; an empty
// "All" means nobody has reported anyone yet; an empty status, that none of
// the reports has it right now.
const narrowed = computed(() => selectedKind.value !== "all" || memberId.value !== undefined);
const emptyTitle = computed(() =>
	debouncedQuery.value.trim() || narrowed.value
		? ts("guild_settings.reports.queue.empty_search_title")
		: selected.value === "all"
			? ts("guild_settings.reports.queue.empty_title")
			: ts("guild_settings.reports.queue.empty_status_title"),
);
const emptyDescription = computed(() =>
	debouncedQuery.value.trim()
		? ts("guild_settings.reports.queue.empty_search_description")
		: narrowed.value
			? ts("guild_settings.reports.queue.empty_filter_description")
			: selected.value === "all"
				? ts("guild_settings.reports.queue.empty_description")
				: ts("guild_settings.reports.queue.empty_status_description"),
);
</script>

<style scoped>
@reference "@/assets/css/main.css";

/* The number opens the report: it keeps its look in the row, and shows it is
   a control on hover and on keyboard focus. */
.report-open {
	@apply cursor-pointer rounded-[3px] underline-offset-2 hover:underline;
}

.report-open:focus-visible {
	outline: 2px solid var(--color-primary);
	outline-offset: 2px;
}

.reports-filters {
	@apply grid grid-cols-1 gap-3 rounded-[8px] p-3 sm:grid-cols-3;
	border: 1px solid var(--console-border);
	background-color: var(--console-input);
}

.report-row {
	@apply cursor-pointer;
}
</style>

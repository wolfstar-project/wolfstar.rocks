<template>
	<section class="console-card" :aria-labelledby="headingId">
		<div class="review-heading">
			<h2 :id="headingId">{{ ts("guild_settings.reports.queue.title") }}</h2>
			<span aria-hidden="true"></span>
			<ManaButton
				variant="icon-only"
				size="xs"
				:loading="status === 'pending'"
				:aria-label="ts('guild_settings.reports.queue.refresh')"
				@click="refresh()"
				icon="ic:round-refresh"
			/>
		</div>

		<div class="mt-4">
			<label class="review-search">
				<UIcon
					name="ic:round-search"
					class="size-4 shrink-0 text-muted"
					aria-hidden="true"
				/>
				<input
					v-model="query"
					type="search"
					maxlength="200"
					:placeholder="ts('guild_settings.reports.queue.search_placeholder')"
					:aria-label="ts('guild_settings.reports.queue.search_aria')"
				/>
			</label>

			<div
				class="mb-4 flex flex-wrap gap-2"
				role="group"
				:aria-label="ts('guild_settings.reports.queue.filter_aria')"
			>
				<button
					v-for="filter in filters"
					:key="filter.value"
					type="button"
					class="review-filter"
					:aria-pressed="filter.value === selected"
					@click="selected = filter.value"
				>
					{{ filter.label }}
				</button>
			</div>

			<DashboardSkeleton v-if="isLoading" kind="table" bare />

			<!-- A failed read is said, not drawn as a queue with no report. -->
			<UAlert
				v-else-if="status === 'error' && entries.length === 0"
				color="error"
				variant="subtle"
				icon="ic:round-error-outline"
				:title="ts('guild_settings.reports.queue.load_failed')"
				:actions="[
					{ label: ts('guild_settings.reports.queue.retry'), onClick: () => refresh() },
				]"
			/>

			<div v-else-if="entries.length === 0" class="review-empty" role="status">
				<span class="review-empty-icon" aria-hidden="true">
					<UIcon name="ic:round-flag" class="size-6 text-muted" />
				</span>
				<p class="text-base font-bold">{{ emptyTitle }}</p>
				<p class="max-w-90 text-[0.8125rem] leading-[1.55] text-muted">
					{{ emptyDescription }}
				</p>
			</div>

			<!-- Scrolls sideways on a phone, so the keyboard can reach it too. -->
			<div
				v-else
				class="overflow-x-auto"
				tabindex="0"
				role="region"
				:aria-label="ts('guild_settings.reports.queue.table_aria')"
			>
				<table
					class="review-table"
					:aria-label="ts('guild_settings.reports.queue.table_aria')"
				>
					<thead>
						<tr>
							<th scope="col">#</th>
							<th scope="col">
								{{ ts("guild_settings.reports.queue.columns.target") }}
							</th>
							<th scope="col">
								{{ ts("guild_settings.reports.queue.columns.reason") }}
							</th>
							<th scope="col">
								{{ ts("guild_settings.reports.queue.columns.status") }}
							</th>
							<th scope="col">
								<span class="sr-only">{{
									ts("guild_settings.reports.queue.columns.filed")
								}}</span>
							</th>
							<th scope="col">
								<span class="sr-only">{{
									ts("guild_settings.reports.queue.columns.details")
								}}</span>
							</th>
						</tr>
					</thead>
					<tbody>
						<tr v-for="report in rows" :key="report.id">
							<td class="font-mono text-xs text-muted">{{ report.id }}</td>
							<td class="truncate text-sm font-semibold text-highlighted">
								{{ report.target }}
							</td>
							<td class="truncate text-[0.8125rem] text-toned" :title="report.reason">
								{{ report.reason }}
							</td>
							<td>
								<GuildLogsPill :tone="report.tone">{{
									report.statusLabel
								}}</GuildLogsPill>
							</td>
							<td>
								<time
									class="font-mono text-xs whitespace-nowrap text-muted"
									:datetime="report.datetime"
									:title="report.fullDate"
								>
									{{ report.at }}
								</time>
							</td>
							<td class="text-right">
								<ManaButton
									variant="icon-only"
									size="xs"
									icon="ic:round-chevron-right"
									aria-haspopup="dialog"
									:aria-label="
										ts('guild_settings.reports.queue.details_open', {
											id: report.id,
										})
									"
									@click="openDetail(report.id)"
								/>
							</td>
						</tr>
					</tbody>
				</table>
			</div>

			<!-- The older reports, a page at a time: without it a server with more
			     than a page of them could never reach the rest. -->
			<div v-if="total > QUEUE_LIMIT" class="mt-3 flex flex-wrap items-center gap-3">
				<p class="text-[0.8125rem] text-muted">
					{{ ts("guild_logs.showing_entries", { shown: entries.length, total }) }}
				</p>
				<span class="grow"></span>
				<UPagination
					v-model:page="page"
					:total="total"
					:items-per-page="QUEUE_LIMIT"
					:sibling-count="0"
					color="neutral"
					variant="outline"
					size="sm"
				/>
			</div>
		</div>

		<GuildReportsDetail
			v-model:open="detailOpen"
			:report="detailReport"
			@review="(mode) => detailReport && openReview(detailReport.id, mode)"
		/>

		<GuildReportsReviewDialog
			v-model:open="reviewOpen"
			:report="reviewReport"
			:mode="reviewMode"
			@closed="onReportClosed"
		/>
	</section>
</template>

<script setup lang="ts">
import type { ReportEntry, ReportReviewOutcome, ReportStatus } from "#shared/types/report";
import type { ReportAction } from "#shared/utils/report-review";
import { REPORT_STATUSES } from "#shared/schemas";

/**
 * The member reports of the open server, newest first, with a filter for each
 * status. A report opens in a panel at the side, where an open one is actioned
 * or dismissed, as it is from Discord.
 */
const { ts } = useI18n();
const { timeLocale } = useAppLocale();
const { guildData } = useGuildData();

const QUEUE_LIMIT = 25;

const headingId = useId();
const selected = ref<ReportStatus | "all">("Open");
// Each status has its own pages: a change of status starts at the first.
const page = ref(1);
watch(selected, () => {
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
});

// The report the side panel shows. It stays set while the panel closes, so
// its content does not empty out during the transition.
const detailReport = ref<ReportEntry | null>(null);
const detailOpen = ref(false);
function openDetail(id: string) {
	const report = entries.value.find((entry) => entry.id === id);
	if (!report) {
		return;
	}
	detailReport.value = report;
	detailOpen.value = true;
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

const filters = computed(() => [
	{ label: ts("guild_settings.reports.queue.status.all"), value: "all" as const },
	...REPORT_STATUSES.map((value) => ({ label: ts(REPORT_STATUS_LABEL_KEYS[value]), value })),
]);

// A first load, or a change of filter, draws the table's skeleton, so rows of
// the last status never pass for this one; a refresh behind rows kept from
// the last visit leaves them on screen.
const switchingFilter = ref(false);
watch([selected, debouncedQuery], () => {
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

const now = new Date();
const rows = computed(() =>
	entries.value.map((report) => {
		const filed = new Date(report.createdAt);
		return {
			at: formatActivityTime(filed, now, timeLocale.value),
			datetime: filed.toISOString(),
			fullDate: filed.toLocaleString(timeLocale.value),
			id: report.id,
			reason: report.reason,
			statusLabel: ts(REPORT_STATUS_LABEL_KEYS[report.status]),
			target: `@${report.targetTag}`,
			tone: REPORT_STATUS_TONES[report.status],
		};
	}),
);

// An empty "All" means nobody has reported anyone yet; an empty status, that
// none of the reports has it right now.
const emptyTitle = computed(() =>
	debouncedQuery.value.trim()
		? ts("guild_settings.reports.queue.empty_search_title")
		: selected.value === "all"
			? ts("guild_settings.reports.queue.empty_title")
			: ts("guild_settings.reports.queue.empty_status_title"),
);
const emptyDescription = computed(() =>
	debouncedQuery.value.trim()
		? ts("guild_settings.reports.queue.empty_search_description")
		: selected.value === "all"
			? ts("guild_settings.reports.queue.empty_description")
			: ts("guild_settings.reports.queue.empty_status_description"),
);
</script>

<style scoped>
@reference "@/assets/css/main.css";

.review-heading {
	@apply flex items-center gap-3;
}

.review-heading h2 {
	@apply text-[1.0625rem] font-semibold whitespace-nowrap;
}

.review-heading > span {
	@apply h-px flex-1;
	background-color: var(--console-border);
}

.review-search {
	@apply mb-3 flex h-10 max-w-80 min-w-0 items-center gap-2 rounded-[6px] px-3;
	background-color: var(--console-input);
	border: 1px solid var(--console-border);
}

.review-search:focus-within {
	outline: 2px solid var(--color-primary);
	outline-offset: -1px;
}

.review-search input {
	@apply min-w-0 flex-auto border-0 bg-transparent p-0 text-sm outline-none;
	color: var(--ui-text-highlighted);
}

.review-search input::placeholder {
	color: var(--ui-text-muted);
}

/* The design's pill filters: a quiet outline, and the picked one tinted. */
.review-filter {
	@apply h-7.5 cursor-pointer rounded-full bg-transparent px-3 text-[0.8125rem] font-semibold text-toned;
	border: 1px solid var(--console-border);
	transition: background-color 150ms ease;
}

.review-filter:hover {
	background-color: var(--console-hover);
}

.review-filter[aria-pressed="true"] {
	@apply text-highlighted;
	background-color: color-mix(in srgb, var(--color-primary) 12%, transparent);
	border-color: var(--color-primary);
}

.review-filter:focus-visible {
	outline: 2px solid var(--color-primary);
	outline-offset: 2px;
}

.review-table {
	@apply w-full min-w-140 table-fixed border-collapse;
}

.review-table th {
	@apply px-2.5 pb-2 text-left text-[0.6875rem] font-bold tracking-[0.06em] uppercase;
	color: var(--ui-text-muted);
}

.review-table td {
	@apply h-12 px-2.5 py-2;
	border-top: 1px solid var(--home-border-subtle);
}

/* The number, the status and the time take what they need; the target and
   the reason share the rest, the reason a little more. */
.review-table th:nth-child(1) {
	@apply w-14;
}

.review-table th:nth-child(2) {
	width: 30%;
}

.review-table th:nth-child(4) {
	@apply w-30;
}

.review-table th:nth-child(5) {
	@apply w-36;
}

.review-table th:nth-child(6) {
	@apply w-12;
}

.review-table td:nth-child(5) {
	@apply text-right;
}

.review-empty {
	@apply mt-3 flex flex-col items-center gap-2.5 rounded-[10px] px-6 py-10 text-center;
	border: 1px dashed var(--console-border);
}

.review-empty-icon {
	@apply flex size-13 items-center justify-center rounded-full;
	background-color: var(--console-active);
}
</style>

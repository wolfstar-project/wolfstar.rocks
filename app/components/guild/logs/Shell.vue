<template>
	<div class="logs-shell" :class="{ 'logs-shell--compact': logDensity === 'compact' }">
		<div class="flex flex-wrap items-center gap-2.5">
			<label class="logs-search">
				<UIcon
					name="ic:round-search"
					class="size-4 shrink-0 text-muted"
					aria-hidden="true"
				/>
				<input
					v-model="search"
					type="search"
					:placeholder="searchPlaceholder ?? ts('guild_logs.search_placeholder')"
					:aria-label="searchLabel ?? ts('guild_logs.search_aria')"
				/>
			</label>
			<slot name="filter" />
			<span class="grow"></span>
			<ManaButton
				variant="icon-only"
				class="size-9 justify-center rounded-[5px] text-muted"
				:loading="status === 'pending'"
				:aria-label="refreshLabel"
				@click="emit('refresh')"
				icon="ic:round-refresh"
			/>
		</div>

		<!-- A panel that belongs to the toolbar, such as the filters of the cases. -->
		<slot name="below-toolbar" />

		<DashboardSkeleton
			v-if="status !== 'success' && status !== 'error' && shown === 0"
			kind="table"
			bare
		/>

		<div v-else-if="shown === 0" class="logs-empty" role="status">
			<span class="logs-empty-icon">
				<UIcon :name="emptyIcon" class="size-6 text-muted" aria-hidden="true" />
			</span>
			<p class="text-base font-bold">{{ emptyTitle }}</p>
			<p v-if="emptyDescription" class="max-w-90 text-[0.8125rem] leading-[1.55] text-muted">
				{{ emptyDescription }}
			</p>
		</div>

		<template v-else>
			<slot />

			<div class="flex flex-wrap items-center gap-3">
				<p class="text-[0.8125rem] text-muted">
					{{ ts("guild_logs.showing_entries", { shown, total }) }}
				</p>
				<span class="grow"></span>
				<!-- The design pages with two arrows around "1 / 3". `UPagination` keeps
				     the paging logic and its keyboard support; its numbered buttons and
				     the jump-to-edge arrows are hidden, and the current page's slot
				     carries the label. -->
				<UPagination
					v-if="total > pageSize"
					v-model:page="page"
					:total="total"
					:items-per-page="pageSize"
					:sibling-count="0"
					color="neutral"
					variant="outline"
					:ui="{
						list: 'gap-2.5',
						first: 'hidden',
						last: 'hidden',
						ellipsis: 'hidden',
					}"
				>
					<template #item="{ item, page: currentPage, pageCount }">
						<span
							:class="
								item.type === 'page' && item.value === currentPage
									? 'logs-page-label'
									: 'hidden'
							"
						>
							{{ currentPage }} / {{ pageCount }}
						</span>
					</template>
				</UPagination>
			</div>
		</template>
	</div>
</template>

<script setup lang="ts">
type AsyncDataStatus = "idle" | "pending" | "success" | "error";

/** The search text, as typed; the tables debounce it before they ask the server. */
const search = defineModel<string>("search", { required: true });
const page = defineModel<number>("page", { required: true });

const {
	status,
	total,
	shown,
	pageSize,
	refreshLabel,
	emptyIcon,
	emptyTitle,
	emptyDescription,
	searchPlaceholder,
	searchLabel,
} = defineProps<{
	status: AsyncDataStatus;
	/** Entries the server holds for the current search and filter. */
	total: number;
	/** Entries on the page being shown. */
	shown: number;
	pageSize: number;
	refreshLabel: string;
	emptyIcon: string;
	emptyTitle: string;
	emptyDescription?: string;
	/** Replaces "Search logs..." for a table that is searched by other things. */
	searchPlaceholder?: string;
	searchLabel?: string;
}>();

const emit = defineEmits<{
	refresh: [];
}>();

const { ts } = useI18n();
// "Compact" in the settings' Message display: one tight line per entry.
const logDensity = useLogDensity();
</script>

<style scoped>
@reference "@/assets/css/main.css";

.logs-shell {
	@apply flex flex-col gap-3.5 rounded-[10px] p-4.5;
	background-color: var(--console-surface);
	border: 1px solid var(--home-border-subtle);
}

.logs-search {
	@apply flex h-10 max-w-80 min-w-0 flex-[1_1_13.75rem] items-center gap-2 rounded-[6px] px-3;
	background-color: var(--console-input);
	border: 1px solid var(--console-border);
}

.logs-search:focus-within {
	outline: 2px solid var(--color-primary);
	outline-offset: -1px;
}

/* Every property the field needs is set here, so nothing a global `input`
   rule adds (padding, border, background) can push the text under the icon. */
.logs-search input {
	@apply min-w-0 flex-auto border-0 bg-transparent p-0 text-sm outline-none;
	color: var(--ui-text-highlighted);
}

.logs-search input::placeholder {
	color: var(--ui-text-muted);
}

.logs-empty {
	@apply flex flex-col items-center gap-2.5 rounded-[10px] px-6 py-10 text-center;
	border: 1px dashed var(--console-border);
}

.logs-empty-icon {
	@apply flex size-13 items-center justify-center rounded-full;
	background-color: var(--console-active);
}

/* The caller renders the entries in the default slot: a `UTable` from `md`
   up (see `LOGS_TABLE_UI`), and below it a list of small cards: what happened,
   why, who and when. */
.logs-shell :deep(.logs-table) {
	@apply overflow-x-auto rounded-[8px];
	border: 1px solid var(--console-border);
}

/* The pager's two arrows: 36px squares with the table's border, as designed. */
.logs-shell :deep(nav[role="navigation"] button),
.logs-shell :deep(nav button[data-slot]) {
	@apply size-9 justify-center rounded-[5px] bg-transparent p-0 ring-0;
	border: 1px solid var(--console-border);
	color: var(--ui-text-toned);
}

.logs-shell :deep(nav button:hover:not(:disabled)) {
	background-color: var(--console-active);
}

.logs-shell :deep(.logs-page-label) {
	@apply text-[0.8125rem] whitespace-nowrap tabular-nums;
	color: var(--ui-text-toned);
}

.logs-shell :deep(.logs-card) {
	@apply flex flex-col gap-2 px-3.5 py-3;
}

.logs-shell :deep(.logs-card + .logs-card) {
	border-top: 1px solid var(--home-border-subtle);
}

.logs-shell :deep(.logs-line) {
	@apply flex min-w-0 items-center gap-2.5;
}

.logs-shell :deep(.logs-member) {
	@apply flex min-w-0 items-center gap-2;
}

.logs-shell :deep(.logs-figure) {
	@apply text-xs whitespace-nowrap text-muted tabular-nums;
}

.logs-shell :deep(.logs-strong) {
	@apply font-semibold text-primary theme-light:text-default;
}

.logs-shell :deep(.logs-case) {
	@apply font-mono text-[0.8125rem] text-primary theme-light:text-default;
}

/* Compact rows: shorter, without avatars or the second line under a name. */
.logs-shell--compact :deep(td) {
	@apply h-8 py-0.5;
}

.logs-shell--compact :deep(td .avatar),
.logs-shell--compact :deep(td p + p),
.logs-shell--compact :deep(.logs-card .avatar) {
	@apply hidden;
}

.logs-shell--compact :deep(.logs-card) {
	@apply gap-1 py-2;
}
</style>

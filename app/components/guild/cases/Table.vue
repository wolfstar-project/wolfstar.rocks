<template>
	<GuildLogsShell
		v-model:search="query"
		v-model:page="page"
		:status="status"
		:total="total"
		:shown="rows.length"
		:page-size="limit"
		:refresh-label="ts('guild_cases.refresh')"
		:search-placeholder="ts('guild_cases.search_placeholder')"
		:search-label="ts('guild_cases.search_aria')"
		empty-icon="ic:round-gavel"
		:empty-title="ts('guild_cases.empty')"
		:empty-description="isFiltered ? ts('guild_logs.no_filter_match') : undefined"
		@refresh="refresh()"
	>
		<template #filter>
			<ManaButton
				variant="secondary"
				class="h-10 rounded-[6px]"
				icon="ic:round-filter-list"
				:aria-expanded="filtersOpen"
				aria-controls="cases-filters"
				@click="filtersOpen = !filtersOpen"
			>
				{{ ts("guild_cases.filters.button") }}
				<span v-if="activeFilters.length > 0" class="text-xs text-muted tabular-nums">
					{{ activeFilters.length }}
				</span>
			</ManaButton>
		</template>

		<template #below-toolbar>
			<div v-if="filtersOpen" id="cases-filters" class="cases-filters">
				<ManaTextInput
					v-model="userIdInput"
					:label="ts('guild_cases.filters.user')"
					:placeholder="ts('guild_cases.filters.id_placeholder')"
					:error-message="userIdError"
					clearable
				/>
				<ManaTextInput
					v-model="moderatorIdInput"
					:label="ts('guild_cases.filters.moderator')"
					:placeholder="ts('guild_cases.filters.id_placeholder')"
					:error-message="moderatorIdError"
					clearable
				/>
				<ManaField :label="ts('guild_cases.filters.type')">
					<ManaSelect v-model="selectedTypeCode" :items="actionTypeItems" />
				</ManaField>
				<ManaField :label="ts('guild_cases.filters.status')">
					<ManaSelect v-model="selectedStatus" :items="statusItems" />
				</ManaField>
				<ManaField :label="ts('guild_cases.filters.source')">
					<ManaSelect v-model="selectedSource" :items="sourceItems" />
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
			:aria-label="ts('guild_cases.table_aria')"
			:style="{ '--logs-min-width': '64.25rem' }"
			:ui="LOGS_TABLE_UI"
			:meta="{ class: { tr: 'cursor-pointer' } }"
			@click="openFromRow"
		/>

		<ul
			data-sentry-mask
			class="logs-table md:hidden"
			:aria-label="ts('guild_cases.table_aria')"
		>
			<li
				v-for="row in rows"
				:key="row.id"
				class="logs-card case-row"
				@click="openFromCard(row.id, $event)"
			>
				<div class="logs-line">
					<button
						type="button"
						class="logs-case case-open"
						aria-haspopup="dialog"
						:aria-label="ts('guild_logs.open_case', { id: row.caseNumber })"
					>
						#{{ row.caseNumber }}
					</button>
					<div class="logs-member">
						<UAvatar v-bind="row.targetAvatar" size="xs" class="shrink-0" />
						<span class="truncate text-sm font-semibold">{{ row.target }}</span>
					</div>
					<span class="grow"></span>
					<GuildLogsPill :tone="row.tone" :icon="row.icon">{{
						row.action
					}}</GuildLogsPill>
				</div>
				<span class="block text-[0.8125rem] leading-[1.45] text-toned">{{
					row.reason
				}}</span>
				<span v-if="row.native" class="case-native" :class="NATIVE_MARK_CLASS">
					<UIcon :name="NATIVE_CASE_ICON" class="size-3 shrink-0" aria-hidden="true" />
					{{ ts("guild_cases.source.native_mark") }}
				</span>
				<div class="logs-line">
					<span class="truncate text-xs text-muted">
						{{ ts("guild_logs.by_moderator", { name: row.moderator }) }}
					</span>
					<span class="grow"></span>
					<GuildLogsPill :tone="row.statusTone">{{ row.statusLabel }}</GuildLogsPill>
					<time class="logs-figure" :datetime="row.datetime" :title="row.fullDate">
						{{ row.at }}
					</time>
				</div>
			</li>
		</ul>
	</GuildLogsShell>

	<GuildCasesDialog
		v-model:open="caseOpen"
		:entry="selectedCase"
		@close-auto-focus="returnFocus"
		@changed="onCaseChanged"
		@removed="onCaseRemoved"
		@filter-member="(id) => applyIdFilter('userId', id)"
		@filter-moderator="(id) => applyIdFilter('moderatorId', id)"
	/>
</template>

<script setup lang="ts">
import type { ModerationCaseDetail, ModerationLogEntry } from "#shared/types/moderation-log";
import type { ModerationCaseSource, ModerationCaseStatus } from "#shared/types/moderation-types";
import type { TableColumn } from "@nuxt/ui";
import { isSnowflake } from "#shared/utils/snowflake";

const { guildData } = useGuildData();
const { ts } = useI18n();
const { timeLocale } = useAppLocale();

const page = ref(1);
const limit = ref(LOGS_PAGE_SIZE);
const offset = computed(() => (page.value - 1) * limit.value);

type IdFilterKey = "userId" | "moderatorId";
type FilterKey = IdFilterKey | "typeCode" | "status" | "source";

const filters = ref<{
	q?: string;
	typeCode?: number;
	status?: ModerationCaseStatus;
	source?: ModerationCaseSource;
	userId?: string;
	moderatorId?: string;
}>({});

const filtersOpen = ref(false);

const selectedTypeCode = ref<number | null>(null);
const actionTypeItems = computed(() => [
	{ label: ts("guild_logs.all_actions"), value: null },
	...MODERATION_TYPE_FILTER_VALUES.map(({ value, label }) => ({
		label: typeLabel(label),
		value,
	})),
]);

function typeLabel(typeName: string) {
	const key = moderationCaseTypeKey(typeName);
	return key ? ts(key) : ts("guild_logs.unknown");
}

watch(selectedTypeCode, (value) => {
	filters.value.typeCode = value ?? undefined;
	page.value = 1;
});

const selectedStatus = ref<ModerationCaseStatus | null>(null);
const statusItems = computed(() => [
	{ label: ts("guild_logs.all_statuses"), value: null },
	...MODERATION_CASE_STATUSES.map((value) => ({
		label: ts(MODERATION_CASE_STATUS_KEY[value]),
		value,
	})),
]);

watch(selectedStatus, (value) => {
	filters.value.status = value ?? undefined;
	page.value = 1;
});

const selectedSource = ref<ModerationCaseSource | null>(null);
const sourceItems = computed(() => [
	{ label: ts("guild_cases.source.all"), value: null },
	...MODERATION_CASE_SOURCES.map((value) => ({
		label: ts(MODERATION_CASE_SOURCE_KEY[value]),
		value,
	})),
]);

watch(selectedSource, (value) => {
	filters.value.source = value ?? undefined;
	page.value = 1;
});

// A member or a moderator is filtered by their Discord ID: the field holds
// what was typed, and the filter is only set once it is a whole ID.
const userIdInput = ref("");
const moderatorIdInput = ref("");

function idError(value: string) {
	const text = value.trim();
	return text !== "" && !isSnowflake(text) ? ts("guild_cases.filters.id_invalid") : undefined;
}

const userIdError = computed(() => idError(userIdInput.value));
const moderatorIdError = computed(() => idError(moderatorIdInput.value));

function syncIdFilter(key: IdFilterKey, value: string) {
	const text = value.trim();
	const next = isSnowflake(text) ? text : undefined;
	if (filters.value[key] === next) return;
	filters.value[key] = next;
	page.value = 1;
}

watch(userIdInput, (value) => syncIdFilter("userId", value));
watch(moderatorIdInput, (value) => syncIdFilter("moderatorId", value));

const query = ref("");
const debouncedQuery = refDebounced(query, 300);
watch(debouncedQuery, (value) => {
	filters.value.q = value.trim() || undefined;
	page.value = 1;
});

/** What is filtered besides the search, one removable chip each. */
const activeFilters = computed(() => {
	const chips: { key: FilterKey; label: string }[] = [];
	if (filters.value.userId) {
		chips.push({
			key: "userId",
			label: ts("guild_logs.filter_member", { name: filters.value.userId }),
		});
	}
	if (filters.value.moderatorId) {
		chips.push({
			key: "moderatorId",
			label: ts("guild_logs.filter_moderator", { name: filters.value.moderatorId }),
		});
	}
	const type = actionTypeItems.value.find((item) => item.value === selectedTypeCode.value);
	if (selectedTypeCode.value !== null && type) {
		chips.push({ key: "typeCode", label: type.label });
	}
	const status = statusItems.value.find((item) => item.value === selectedStatus.value);
	if (selectedStatus.value !== null && status) {
		chips.push({ key: "status", label: status.label });
	}
	const source = sourceItems.value.find((item) => item.value === selectedSource.value);
	if (selectedSource.value !== null && source) {
		chips.push({ key: "source", label: source.label });
	}
	return chips;
});

function clearFilter(key: FilterKey) {
	if (key === "userId") userIdInput.value = "";
	else if (key === "moderatorId") moderatorIdInput.value = "";
	else if (key === "typeCode") selectedTypeCode.value = null;
	else if (key === "source") selectedSource.value = null;
	else selectedStatus.value = null;
}

const isFiltered = computed(() => Boolean(debouncedQuery.value) || activeFilters.value.length > 0);

const guildId = computed(() => guildData.value?.id);
const { entries, total, status, refresh, patchEntries } = useModerationLog({
	guildId,
	limit,
	offset,
	filters,
});

// The case shown in the dialog. It stays set while the dialog closes, so its
// content does not empty out during the transition.
const selectedCase = ref<ModerationLogEntry | null>(null);
const caseOpen = ref(false);
// Opened by code rather than through a trigger, the dialog has nothing to give
// focus back to on its own: the button that opened it is kept for that.
let opener: HTMLElement | null = null;
let focusFiltersOnClose = false;

// A drag over the reason to copy it ends in a click on the row: it selects, it
// does not open. Only a selection that reaches into this row counts.
function hasTextSelectionIn(row: Element | null) {
	const selection = window.getSelection();
	return Boolean(row && selection && !selection.isCollapsed && selection.containsNode(row, true));
}

function openFromCard(caseId: string, event: MouseEvent) {
	const onNumber = event.target instanceof Element && event.target.closest(".case-open");
	if (onNumber || !hasTextSelectionIn(event.currentTarget as Element)) openCase(caseId, event);
}

// The row is not a tab stop: the case number in it stays the one control a
// keyboard reaches, and a click anywhere else in the row clicks it.
function openFromRow(event: MouseEvent) {
	if (!(event.target instanceof Element)) return;
	if (event.target.closest("a, button, input, label, select, textarea")) return;
	const row = event.target.closest("tbody tr");
	if (hasTextSelectionIn(row)) return;
	row?.querySelector<HTMLElement>(".case-open")?.click();
}

function openCase(caseId: string, event: Event) {
	const entry = entries.value.find((item) => item.id === caseId);
	if (!entry) return;
	// A card opens its case from anywhere, so focus goes back to the case number inside it.
	const row = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
	opener = row?.querySelector<HTMLElement>(".case-open") ?? row;
	selectedCase.value = entry;
	caseOpen.value = true;
}

// A case that was edited or archived replaces its row, and the dialog keeps the new one.
function onCaseChanged(updated: ModerationLogEntry) {
	patchEntries((current) => current.map((item) => (item.id === updated.id ? updated : item)));
	if (selectedCase.value?.id === updated.id) selectedCase.value = updated;
}

// A link to a case (`/guilds/:id/cases/:case`) lands here with the case to
// open: it is read on its own, since it may be on no page of the list.
const { pendingCase } = useActiveGuild();
const toast = useToast();
watch(
	[pendingCase, guildId],
	async ([reference, guild]) => {
		if (reference === null || !guild) return;
		pendingCase.value = null;
		try {
			selectedCase.value = await $fetch<ModerationCaseDetail>(
				`/api/guilds/${guild}/cases/${encodeURIComponent(reference)}`,
			);
			opener = null;
			caseOpen.value = true;
		} catch {
			toast.add({
				color: "error",
				description: ts("guild_cases.open_failed"),
				icon: "heroicons:x-circle",
			});
		}
	},
	{ immediate: true },
);

function onCaseRemoved(caseId: string) {
	patchEntries((current) => current.filter((item) => item.id !== caseId));
}

function applyIdFilter(key: IdFilterKey, id: string) {
	if (key === "userId") userIdInput.value = id;
	else moderatorIdInput.value = id;
	// The rows change under the filter, so focus lands on the filters it opened.
	filtersOpen.value = true;
	focusFiltersOnClose = true;
	caseOpen.value = false;
}

function returnFocus(event: Event) {
	event.preventDefault();
	const target = focusFiltersOnClose
		? document.querySelector<HTMLElement>("#cases-filters input")
		: opener;
	focusFiltersOnClose = false;
	if (target?.isConnected) target.focus();
}

const now = new Date();

const rows = computed(() =>
	entries.value.map((entry) => {
		const { metadata } = entry;
		const typeName = typeLabel(entry.typeName);
		const created = entry.createdAt ? new Date(entry.createdAt) : null;
		const target = entry.targetMember?.user?.username;
		return {
			// A case that reverses another one (an unban, an unmute) carries the
			// same type with the undo flag, so it is told apart here.
			action: metadata.undo ? ts("guild_logs.undo_action", { action: typeName }) : typeName,
			at: created ? formatActivityTime(created, now, timeLocale.value) : "–",
			id: entry.id,
			caseNumber: entry.caseNumber,
			datetime: entry.createdAt ?? undefined,
			fullDate: created?.toLocaleString(timeLocale.value),
			icon: moderationCaseTypeIcon(entry.typeName),
			moderator: entry.moderatorMember
				? auditLogMemberName(entry.moderatorMember)
				: ts("guild_logs.unknown"),
			moderatorAvatar: auditLogMemberAvatar(entry.moderatorMember),
			moderatorId: entry.moderatorId,
			native: metadata.native,
			reason: entry.reason ?? ts("guild_logs.no_reason"),
			statusLabel: ts(MODERATION_CASE_STATUS_KEY[entry.status]),
			statusTone: MODERATION_CASE_STATUS_TONE[entry.status],
			target: target ? `@${target}` : ts("guild_logs.unknown"),
			targetAvatar: auditLogMemberAvatar(entry.targetMember),
			targetId: entry.userId ?? "",
			tone: moderationCaseTone(entry),
		};
	}),
);

type Row = (typeof rows.value)[number];

const UAvatar = resolveComponent("UAvatar");
const UIcon = resolveComponent("UIcon");
const GuildLogsPill = resolveComponent("GuildLogsPill");

function memberCell(avatar: Row["targetAvatar"], name: string, id: string, strong: boolean) {
	return h("div", { class: "logs-member" }, [
		h(UAvatar, { ...avatar, class: "shrink-0", size: "xs" }),
		h("div", { class: "min-w-0" }, [
			h(
				"p",
				{ class: ["truncate text-sm text-highlighted", strong ? "font-semibold" : ""] },
				name,
			),
			id ? h("p", { class: "truncate font-mono text-[0.6875rem] text-muted" }, id) : null,
		]),
	]);
}

// Utilities, not a scoped rule: the table's cells are rendered by `UTable`, outside this component's scope.
const NATIVE_MARK_CLASS =
	"inline-flex items-center gap-1 text-[0.6875rem] leading-none font-medium text-muted";

/** Tells a case a moderator applied by hand in Discord from one WolfStar applied. */
function nativeMark() {
	return h("span", { class: ["case-native", NATIVE_MARK_CLASS] }, [
		h(UIcon, { "name": NATIVE_CASE_ICON, "class": "size-3 shrink-0", "aria-hidden": "true" }),
		ts("guild_cases.source.native_mark"),
	]);
}

function caseCell(row: Row) {
	return h("div", { class: "flex flex-col items-start gap-0.5" }, [
		h(
			"button",
			{
				"type": "button",
				"class": "logs-case case-open",
				"aria-haspopup": "dialog",
				"aria-label": ts("guild_logs.open_case", { id: row.caseNumber }),
				"onClick": (event: Event) => openCase(row.id, event),
			},
			`#${row.caseNumber}`,
		),
		h("span", { class: "case-hash font-mono text-[0.6875rem] text-muted" }, row.id),
	]);
}

function dateCell(row: Row) {
	return h("time", { class: "logs-figure", datetime: row.datetime, title: row.fullDate }, row.at);
}

const columns = computed<TableColumn<Row>[]>(() => [
	{
		accessorKey: "caseNumber",
		header: ts("guild_logs.columns.case"),
		meta: logsColumnWidth("w-24"),
		cell: ({ row }) => caseCell(row.original),
	},
	{
		accessorKey: "target",
		header: ts("guild_logs.columns.user"),
		cell: ({ row }) =>
			memberCell(row.original.targetAvatar, row.original.target, row.original.targetId, true),
	},
	{
		accessorKey: "action",
		header: ts("guild_logs.columns.type"),
		meta: logsColumnWidth("w-48"),
		cell: ({ row }) =>
			h("div", { class: "flex min-w-0 flex-col items-start gap-1" }, [
				h(
					GuildLogsPill,
					{
						tone: row.original.tone,
						icon: row.original.icon,
						title: row.original.action,
					},
					() => row.original.action,
				),
				row.original.native ? nativeMark() : null,
			]),
	},
	{
		accessorKey: "moderator",
		header: ts("guild_logs.columns.moderator"),
		cell: ({ row }) =>
			memberCell(
				row.original.moderatorAvatar,
				row.original.moderator,
				row.original.moderatorId,
				false,
			),
	},
	{
		accessorKey: "reason",
		header: ts("guild_logs.columns.reason"),
		meta: logsColumnWidth("w-[22%]"),
		cell: ({ row }) =>
			h("span", { class: "block truncate", title: row.original.reason }, row.original.reason),
	},
	{
		accessorKey: "at",
		header: ts("guild_logs.columns.date"),
		meta: logsColumnWidth("w-38"),
		cell: ({ row }) => dateCell(row.original),
	},
	{
		accessorKey: "statusLabel",
		header: ts("guild_logs.columns.status"),
		meta: logsColumnWidth("w-28"),
		cell: ({ row }) =>
			h(GuildLogsPill, { tone: row.original.statusTone }, () => row.original.statusLabel),
	},
]);
</script>

<style scoped>
@reference "@/assets/css/main.css";

/* The case number opens the case: it keeps its look in the row, and shows
   it is a control on hover and on keyboard focus. */
.case-open {
	@apply cursor-pointer rounded-[3px] underline-offset-2 hover:underline;
}

.cases-filters {
	@apply grid grid-cols-1 gap-3 rounded-[8px] p-3 sm:grid-cols-2 xl:grid-cols-5;
	border: 1px solid var(--console-border);
	background-color: var(--console-input);
}

.case-row {
	@apply cursor-pointer;
}

.case-open:focus-visible {
	outline: 2px solid var(--color-primary);
	outline-offset: 2px;
}
</style>

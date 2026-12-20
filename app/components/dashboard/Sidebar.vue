<template>
	<div class="dashboard-sidebar" :class="{ 'dashboard-sidebar--floating': floating }">
		<ManaAppSidebar
			:groups="groups"
			:active-id="section"
			:collapsed="collapsedGroups"
			:label="ts('dashboard.nav_aria')"
			@select="open"
			@toggle-group="toggleGroup"
		>
			<template #header>
				<div class="dashboard-sidebar-header">
					<template v-if="guildData">
						<UAvatar
							:src="guildIconSrc"
							:text="guildData.acronym"
							:alt="guildData.name"
							:ui="{ root: 'size-7 shrink-0' }"
						/>
						<span class="min-w-0 flex-1 truncate text-[0.9375rem] font-semibold">
							{{ guildData.name }}
						</span>
					</template>
					<template v-else>
						<USkeleton class="size-7 shrink-0 rounded-full" />
						<USkeleton class="h-4 w-28 rounded" />
					</template>
				</div>
			</template>

			<template #group-before="{ group }">
				<div
					v-if="group.id === firstCategoryId && recentChips.length > 0"
					class="dashboard-nav-recent"
				>
					<UIcon
						name="ic:round-access-time"
						class="size-3.5 shrink-0 text-muted"
						:title="ts('dashboard.nav_recent')"
					/>
					<button
						v-for="item of recentChips"
						:key="item.id"
						type="button"
						class="dashboard-nav-chip"
						@click="open(item.id)"
					>
						<UIcon :name="item.icon" class="size-3 shrink-0" aria-hidden="true" />
						<span>{{ item.label }}</span>
					</button>
				</div>
			</template>

			<template #group-trailing="{ group, collapsed }">
				<span
					v-if="collapsed && groupHasCurrent(group.id)"
					class="size-1.5 shrink-0 rounded-full bg-primary"
					:title="ts('dashboard.nav_current_group')"
				></span>
			</template>

			<template #item-badge="{ item: entry }">
				<template v-for="item of [rowOf(entry.id)]" :key="entry.id">
					<span v-if="item.comingSoon" class="dashboard-nav-soon">
						{{ ts("dashboard.coming_soon.badge") }}
					</span>
					<span v-if="item.count !== null" class="dashboard-nav-count">{{
						item.count
					}}</span>
					<ManaBadge v-if="item.badge" :variant="item.badge.variant">
						{{ item.badge.label }}
					</ManaBadge>
				</template>
			</template>

			<template #item-trailing="{ item: entry }">
				<button
					v-for="item of [rowOf(entry.id)].filter((row) => row.pinnable)"
					:key="entry.id"
					type="button"
					class="dashboard-nav-pin"
					:class="{ 'dashboard-nav-pin--on': item.pinned }"
					:aria-pressed="item.pinned"
					:aria-label="
						ts(item.pinned ? 'dashboard.nav_unpin' : 'dashboard.nav_pin', {
							name: item.label,
						})
					"
					@click="togglePin(item.id)"
				>
					<UIcon name="ic:round-push-pin" class="size-4" aria-hidden="true" />
				</button>
			</template>
		</ManaAppSidebar>

		<DashboardAccountCard :floating />
	</div>
</template>

<script setup lang="ts">
import type { DashboardNavBadge, DashboardNavGroup, DashboardNavItem } from "~/utils/dashboard-nav";
import type { ManaSidebarGroup } from "~/utils/mana";
const { floating = false } = defineProps<{
	/**
	 * Lays the account card over the server rail and the foot of the sidebar,
	 * as the console design does; otherwise it stays in the flow.
	 */
	floating?: boolean;
}>();

const emit = defineEmits<{
	/** A section was opened, so a phone can show its page. */
	navigate: [];
}>();

const { ts } = useI18n();
const { guildData } = useGuildData();
const { guildSettings } = useGuildSettings();
const { goToSection, section } = useDashboardNavigation();
const { activeGuildId } = useActiveGuild();
// The count of the error log, so a failure is seen without opening the page.
const { total: errorCount } = useGuildErrors(activeGuildId);
const { isGroupOpen, isPinned, recent, recordVisit, toggleGroup, togglePin } =
	useDashboardNavPrefs();

const guildIconSrc = computed(() => resolveGuildIconSrc(guildData.value, { size: 64 }));

// Only the categories of the modules have a title, and fold away under it.
const GROUP_LABEL_KEYS: Partial<Record<DashboardNavGroup, string>> = {
	engagement: "dashboard.nav_groups.engagement",
	moderation: "dashboard.nav_groups.moderation",
	utility: "dashboard.nav_groups.utility",
};

function open(slug: string) {
	goToSection(slug);
	emit("navigate");
}

// A visit counts once the section is actually shown: the unsaved-changes dialog
// can hold the navigation back.
watch(
	section,
	(slug) => {
		recordVisit(slug);
	},
	{ immediate: true },
);

function toBadge(badge: DashboardNavBadge | undefined) {
	if (badge === undefined) return null;
	return {
		label: badge === "new" ? ts("dashboard.nav_badge_new") : ts("dashboard.nav_badge_beta"),
		variant: DASHBOARD_NAV_BADGE_VARIANTS[badge],
	};
}

function rowCount(slug: string): number | null {
	if (slug === "modules")
		return guildSettings.value ? countEnabledModules(guildSettings.value) : null;
	// No count while nothing failed: a 0 beside the entry would read as something to look at.
	if (slug === "errors") return errorCount.value ? errorCount.value : null;
	return null;
}

function toRow(item: DashboardNavItem) {
	return {
		badge: toBadge(item.badge),
		comingSoon: item.comingSoon === true,
		count: rowCount(item.slug),
		group: item.group,
		icon: item.icon,
		id: item.slug,
		label: ts(item.labelKey),
		pinnable: isModuleGroup(item.group) && !item.comingSoon,
		pinned: isPinned(item.slug),
	};
}

type NavRow = ReturnType<typeof toRow>;

const rows = computed(() => DASHBOARD_NAV.map(toRow));
const rowsById = computed(() => new Map(rows.value.map((row) => [row.id, row])));

/** The row of a sidebar entry: every entry the sidebar draws is one of them. */
function rowOf(id: string): NavRow {
	return rowsById.value.get(id)!;
}

// Chips repeat sections the list already shows, so only unpinned,
// non-current ones are offered.
const recentChips = computed(() =>
	recent.value
		.map((slug) => rows.value.find((item) => item.id === slug))
		.filter((item): item is NavRow => item !== undefined)
		.filter((item) => item.pinnable && item.id !== section.value && !item.pinned)
		.slice(0, 3),
);

const SECTION_GROUPS = ["overview", ...DASHBOARD_MODULE_GROUPS, "tools"] as const;

// The pinned sections sit above the categories, whichever category they belong to.
const groups = computed((): ManaSidebarGroup<NavRow>[] => {
	const all = rows.value;
	const pinned = all.filter((item) => item.pinnable && item.pinned);
	const sectionGroups = SECTION_GROUPS.map((id) => {
		const labelKey = GROUP_LABEL_KEYS[id];
		return {
			collapsible: labelKey !== undefined,
			fixed: !isModuleGroup(id),
			id,
			items: all.filter((item) => item.group === id && !(item.pinnable && item.pinned)),
			label: labelKey === undefined ? undefined : ts(labelKey),
		};
	});
	const byId = (id: string) => sectionGroups.filter((group) => group.id === id);
	const categories = sectionGroups.filter((group) => isModuleGroup(group.id));
	const shortcuts = { id: "shortcuts", items: pinned, label: ts("dashboard.nav_pinned") };

	// As in Mana's AppShell, the general entries open the list: Home and the
	// Modules, then Commands, Dashboard access and Logs, then the categories.
	// Those general entries stay put while the pins and the categories scroll.
	return [...byId("overview"), ...byId("tools"), shortcuts, ...categories].filter(
		(group) => group.items.length > 0,
	);
});

const collapsedGroups = computed(() =>
	Object.fromEntries(SECTION_GROUPS.map((id) => [id, !isGroupOpen(id)])),
);

// The recent modules sit above the categories of the modules.
const firstCategoryId = computed(
	() => groups.value.find((group) => DASHBOARD_MODULE_GROUPS.some((id) => id === group.id))?.id,
);

function groupHasCurrent(id: string) {
	return rows.value.some((item) => item.group === id && item.id === section.value);
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.dashboard-sidebar {
	@apply flex h-full min-h-0 flex-col;
}

.dashboard-sidebar-header {
	@apply flex h-9 items-center gap-2.5 px-1;
}

/* The list scrolls out above the floating account card, never under it. */
.dashboard-sidebar--floating :deep(.mana-app-sidebar-scroller) {
	padding-bottom: 4.75rem;

	/* The phone's account card is taller. */
	@variant max-sm {
		padding-bottom: 7rem;
	}
}

.dashboard-nav-recent {
	@apply my-4 flex flex-wrap items-center gap-1.5 px-2;
}

.dashboard-nav-chip {
	@apply inline-flex h-6.5 cursor-pointer items-center gap-1.25 rounded-full py-0 pr-2.25 pl-1.75 text-xs font-medium whitespace-nowrap;
	border: 1px solid var(--border-subtle);
	background-color: var(--background-mod-subtle);
	color: var(--text-subtle);
	transition:
		background-color var(--motion-fast) var(--ease-console),
		scale var(--motion-fast) var(--ease-console);
}

.dashboard-nav-chip:hover {
	background-color: var(--background-mod-normal);
	color: var(--text-default);
}

.dashboard-nav-chip:active {
	scale: 0.96;
}

.dashboard-nav-soon {
	@apply shrink-0 rounded-full px-1.5 py-px text-[0.625rem] font-semibold tracking-[0.04em] uppercase;
	background-color: var(--background-mod-subtle);
	color: var(--text-muted);
}

.dashboard-nav-count {
	@apply shrink-0 font-mono text-[0.6875rem] tabular-nums;
	color: var(--text-muted);
}

.dashboard-nav-pin {
	@apply flex size-7.5 shrink-0 cursor-pointer items-center justify-center rounded-(--radius-sm) border-0 bg-transparent opacity-0;
	color: var(--icon-muted);
	transition:
		opacity var(--motion-fast) var(--ease-console),
		color var(--motion-fast) var(--ease-console),
		scale var(--motion-fast) var(--ease-console);
}

.dashboard-nav-pin:active {
	scale: 0.9;
}

.dashboard-nav-pin:hover {
	background-color: var(--background-mod-subtle);
	color: var(--icon-strong);
}

.dashboard-nav-pin--on,
.dashboard-nav-pin--on:hover {
	@apply opacity-100;
	color: var(--color-primary);
}

:deep(.mana-app-sidebar-row:hover) .dashboard-nav-pin,
:deep(.mana-app-sidebar-row:focus-within) .dashboard-nav-pin,
.dashboard-nav-pin:focus-visible {
	@apply opacity-100;
}

/* Touch screens have no hover, so the pin stays reachable. */
@media (hover: none) {
	.dashboard-nav-pin {
		@apply opacity-75;
	}
}

.dashboard-nav-pin:focus-visible,
.dashboard-nav-chip:focus-visible {
	outline: 2px solid var(--border-focus);
	outline-offset: -2px;
}
</style>

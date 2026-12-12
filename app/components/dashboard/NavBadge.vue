<template>
	<ManaBadge v-if="badge" :variant="DASHBOARD_NAV_BADGE_VARIANTS[badge]">
		{{ badge === "new" ? ts("dashboard.nav_badge_new") : ts("dashboard.nav_badge_beta") }}
	</ManaBadge>
</template>

<script setup lang="ts">
import type { DashboardNavBadge } from "~/utils/dashboard-nav";

/**
 * The NEW or BETA tag of a section, drawn the way the sidebar draws it, for
 * the other places that name the section: its module card, its summary row and
 * its page.
 */
const { slug } = defineProps<{
	/** The section whose tag to show; nothing is drawn when it has none. */
	slug: string;
}>();

const { ts } = useI18n();
const badge = computed<DashboardNavBadge | undefined>(() => findDashboardNavItem(slug)?.badge);
</script>

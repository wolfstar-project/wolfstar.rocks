import type { SingleSettingKey } from "#shared/types";
import type { ModuleSwitchKey } from "#shared/utils/guild-modules";

/**
 * The categories the feature modules sit in, in sidebar order: what keeps the
 * server safe, what runs it, and what brings members in.
 */
export const DASHBOARD_MODULE_GROUPS = ["moderation", "utility", "engagement"] as const;

export type DashboardModuleGroup = (typeof DASHBOARD_MODULE_GROUPS)[number];

/**
 * `overview` and `tools` have no title: the overview holds the two pages about
 * the server, each module group the feature modules of one category, and
 * `tools` what is not a module: the commands, the access, the cases and the logs.
 */
export type DashboardNavGroup = "overview" | DashboardModuleGroup | "tools";

export function isModuleGroup(group: DashboardNavGroup): group is DashboardModuleGroup {
	return (DASHBOARD_MODULE_GROUPS as readonly string[]).includes(group);
}

export interface DashboardNavItem {
	/** Section slug the item opens; `""` is the overview. */
	slug: string;
	labelKey: string;
	icon: string;
	group: DashboardNavGroup;
	/**
	 * The switch that turns the section's feature on, when it has one: a flag
	 * of the `Modules` table, or the switch of the feature's own table.
	 */
	moduleKey?: ModuleSwitchKey;
	/** A setting the feature does nothing without, such as the honeypot's channel. */
	requiredKey?: SingleSettingKey;
	/**
	 * The section is announced but not built: the bot has the feature, the
	 * dashboard has no routes for it yet, so it opens a placeholder page.
	 */
	comingSoon?: boolean;
	/** What the section will do, for its placeholder page. */
	descriptionKey?: string;
	/**
	 * A tag the sidebar shows beside the entry: `new` for a module just added
	 * (a red NEW), `beta` for one still being tried out (a blurple BETA).
	 */
	badge?: DashboardNavBadge;
}

export type DashboardNavBadge = "new" | "beta";

/** The Mana badge each tag is drawn with: red for NEW, blurple for BETA. */
export const DASHBOARD_NAV_BADGE_VARIANTS = {
	beta: "primary",
	new: "critical",
} as const satisfies Record<DashboardNavBadge, string>;

/**
 * Every section of `/app`, in sidebar order. The sidebar, the phone tab bar and
 * the page title all read this list, so a section is added in one place.
 */
export const DASHBOARD_NAV: readonly DashboardNavItem[] = [
	{ group: "overview", icon: "ic:round-dashboard", labelKey: "dashboard.nav.overview", slug: "" },
	{
		group: "overview",
		icon: "ic:round-grid-view",
		labelKey: "dashboard.nav.modules",
		slug: "modules",
	},
	{
		group: "overview",
		icon: "ic:round-insights",
		labelKey: "dashboard.nav.statistics",
		slug: "statistics",
	},
	{
		group: "moderation",
		icon: "ic:round-shield",
		labelKey: "dashboard.nav.automod",
		moduleKey: "modulesAutomod",
		slug: "automod",
	},
	{
		group: "moderation",
		icon: "ic:round-gavel",
		labelKey: "dashboard.nav.moderation",
		moduleKey: "modulesModeration",
		slug: "moderation",
	},
	{
		group: "moderation",
		icon: "ic:round-flag",
		labelKey: "dashboard.nav.reports",
		moduleKey: "modulesReports",
		slug: "reports",
	},
	{
		group: "moderation",
		icon: "ic:round-verified-user",
		labelKey: "dashboard.nav.joinguard",
		moduleKey: "joinGuardEnabled",
		slug: "joinguard",
	},
	{
		badge: "beta",
		group: "moderation",
		icon: "ic:round-gpp-maybe",
		labelKey: "dashboard.nav.antinuke",
		moduleKey: "antiNukeEnabled",
		slug: "antinuke",
	},
	{
		badge: "beta",
		group: "moderation",
		icon: "ic:round-group-off",
		labelKey: "dashboard.nav.antiraid",
		moduleKey: "antiRaidEnabled",
		slug: "antiraid",
	},
	{
		group: "moderation",
		icon: "ic:round-hive",
		labelKey: "dashboard.nav.honeypot",
		moduleKey: "modulesHoneypot",
		requiredKey: "honeypotChannel",
		slug: "honeypot",
	},
	{
		group: "moderation",
		icon: "ic:round-rate-review",
		labelKey: "dashboard.nav.appeals",
		moduleKey: "appealsEnabled",
		slug: "appeals",
	},
	{
		group: "moderation",
		icon: "ic:round-timer",
		labelKey: "dashboard.nav.autodelete",
		moduleKey: "modulesAutodelete",
		slug: "autodelete",
	},
	{
		group: "moderation",
		icon: "ic:round-cleaning-services",
		labelKey: "dashboard.nav.autopurge",
		moduleKey: "modulesAutopurge",
		slug: "autopurge",
	},
	{
		group: "moderation",
		icon: "ic:round-notifications",
		labelKey: "dashboard.nav.channels",
		moduleKey: "modulesLogs",
		slug: "channels",
	},
	{
		group: "utility",
		icon: "ic:round-people",
		labelKey: "dashboard.nav.roles",
		moduleKey: "modulesRoles",
		slug: "roles",
	},
	{
		group: "utility",
		icon: "ic:round-schedule-send",
		labelKey: "dashboard.nav.automessage",
		moduleKey: "modulesAutomessage",
		slug: "automessage",
	},
	{
		group: "engagement",
		icon: "ic:round-checklist",
		labelKey: "dashboard.nav.onboarding",
		moduleKey: "onboardingEnabled",
		slug: "onboarding",
	},
	// Staryl's module, after WolfStar's: its switch is Staryl's own, so it has no `moduleKey`.
	{
		group: "engagement",
		icon: "ic:round-rss-feed",
		labelKey: "dashboard.nav.social",
		slug: "social",
	},
	{
		group: "tools",
		icon: "ic:round-terminal",
		labelKey: "dashboard.nav.commands",
		slug: "commands",
	},
	{
		group: "tools",
		icon: "ic:round-admin-panel-settings",
		labelKey: "dashboard.nav.access",
		slug: "access",
	},
	{
		group: "tools",
		icon: "ic:round-description",
		labelKey: "dashboard.nav.logs",
		slug: "logs",
	},
	{
		group: "tools",
		icon: "ic:round-error-outline",
		labelKey: "dashboard.nav.errors",
		slug: "errors",
	},
];

export function findDashboardNavItem(slug: string): DashboardNavItem | undefined {
	return DASHBOARD_NAV.find((item) => item.slug === slug);
}

/** The shape a section's loading skeleton takes. */
export type DashboardSkeletonKind = "overview" | "modules" | "table" | "form";

// The sections whose page is a list of rows rather than a form.
const TABLE_SECTIONS: ReadonlySet<string> = new Set([
	"automod",
	"autodelete",
	"autopurge",
	"errors",
	"logs",
	"social",
]);

/**
 * Which skeleton stands in for a section while it loads: the overview and the
 * modules grid their own, the logs and the lists of rows a table, every other
 * settings page a form.
 */
export function dashboardSkeletonKind(slug: string): DashboardSkeletonKind {
	if (slug === "") return "overview";
	if (slug === "modules") return "modules";
	if (TABLE_SECTIONS.has(slug)) return "table";
	return "form";
}

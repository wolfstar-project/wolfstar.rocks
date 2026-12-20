import type { ToggleSettingKey } from "../types/configurableData";

/**
 * The feature modules of the V7 `Modules` table: the dashboard flips them, the
 * bot reads them before running a subsystem.
 *
 * Each entry maps a `modules*` setting to the sidebar label, the `/app`
 * section where the subsystem is configured, and the help copy shown on the
 * module card. Keep this list in step with the `Modules` model of the contract.
 *
 * `logs` is the switch of the Events, the logs of what happens in the server:
 * turned off, the bot sends none of them, while the moderation log, the
 * reports and the honeypot's log, of other modules, are still sent. Commands is
 * a section of its own, and so is Logs, the records of what happened, which
 * sits next to it in the sidebar.
 */
export const GUILD_MODULES = [
	{
		descriptionKey: "guild_settings.modules.descriptions.automod",
		icon: "lucide:shield-alert",
		key: "modulesAutomod",
		labelKey: "dashboard.nav.automod",
		section: "automod",
	},
	{
		descriptionKey: "guild_settings.modules.descriptions.moderation",
		icon: "lucide:gavel",
		key: "modulesModeration",
		labelKey: "dashboard.nav.moderation",
		section: "moderation",
	},
	{
		descriptionKey: "guild_settings.modules.descriptions.roles",
		icon: "lucide:users",
		key: "modulesRoles",
		labelKey: "dashboard.nav.roles",
		section: "roles",
	},
	{
		descriptionKey: "guild_settings.modules.descriptions.channels",
		icon: "lucide:bell",
		key: "modulesLogs",
		labelKey: "dashboard.nav.channels",
		section: "channels",
	},
] as const satisfies readonly GuildModuleDefinition[];

/** What an entry of `GUILD_MODULES` holds. */
export interface GuildModuleDefinition {
	descriptionKey: string;
	icon: string;
	key: Extract<ToggleSettingKey, `modules${string}`>;
	labelKey: string;
	/** A line under the description, for what the switch does not do yet. */
	noteKey?: string;
	section: string;
}

export type GuildModuleEntry = (typeof GUILD_MODULES)[number];
type GuildModuleKey = GuildModuleEntry["key"];

/**
 * The switches of the modules that are set up in a table of their own: the
 * reports, the honeypot, the appeals, the join guard, the onboarding, and the channels of
 * the Auto-* modules, which stay while their flag of `Modules` is off and do nothing.
 * They are shown, counted and flipped with the other flags.
 */
const OWN_TABLE_MODULE_SWITCHES = [
	"modulesReports",
	"modulesHoneypot",
	"appealsEnabled",
	"joinGuardEnabled",
	"antiNukeEnabled",
	"antiRaidEnabled",
	"onboardingEnabled",
	"modulesAutodelete",
	"modulesAutopurge",
	"modulesAutomessage",
] as const satisfies readonly ToggleSettingKey[];

export type ModuleSwitchKey = GuildModuleKey | (typeof OWN_TABLE_MODULE_SWITCHES)[number];

/** Every module switch: the `Modules` flags, then the switches of the other modules. */
export const MODULE_SWITCH_KEYS: readonly ModuleSwitchKey[] = [
	...GUILD_MODULES.map((module) => module.key),
	...OWN_TABLE_MODULE_SWITCHES,
];

/**
 * The modules another service of the WolfStar Project holds. Their switch and
 * their settings are behind that service's API, never in `GuildData`: the
 * dashboard reads and writes them through routes of its own, at once, so they
 * are not counted with the switches above nor staged with them.
 * `docs/arch/external-modules.md` says how to add one.
 */
export const EXTERNAL_GUILD_MODULES = [
	{
		descriptionKey: "guild_settings.modules.descriptions.social",
		icon: "lucide:rss",
		key: "social",
		labelKey: "dashboard.nav.social",
		section: "social",
		service: "Staryl",
	},
] as const satisfies readonly ExternalGuildModuleDefinition[];

/** What an entry of `EXTERNAL_GUILD_MODULES` holds. */
export interface ExternalGuildModuleDefinition {
	descriptionKey: string;
	icon: string;
	/** The module's name in code, and the segment of its routes: `/api/guilds/:guild/<key>`. */
	key: string;
	labelKey: string;
	/** The section of `/app` that configures it. */
	section: string;
	/** The bot that runs the module, as the glossary writes it. */
	service: "Staryl";
}

export type GuildModuleFlags = Partial<Record<ModuleSwitchKey, boolean | null | undefined>>;

/** Counts the module switches that are on in `settings`. */
export function countEnabledModules(settings: GuildModuleFlags | null | undefined): number {
	if (!settings) {
		return 0;
	}

	return MODULE_SWITCH_KEYS.filter((key) => settings[key] === true).length;
}

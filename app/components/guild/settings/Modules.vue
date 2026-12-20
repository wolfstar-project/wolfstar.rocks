<template>
	<DashboardPageHeader
		:title="ts('guild_settings.modules.title')"
		:description="ts('guild_settings.modules.subtitle')"
	>
		<UBadge color="primary" variant="soft" size="lg" class="font-semibold">
			{{
				ts("guild_settings.modules.enabled_count", {
					enabled: enabledCount,
					total: MODULE_SWITCH_KEYS.length,
				})
			}}
		</UBadge>
		<ManaButton variant="secondary" size="sm" @click="setAll(true)">
			{{ ts("guild_settings.modules.enable_all") }}
		</ManaButton>
		<ManaButton variant="secondary" size="sm" @click="setAll(false)">
			{{ ts("guild_settings.modules.disable_all") }}
		</ManaButton>
	</DashboardPageHeader>

	<GuildSettingsForm
		:schema="schema"
		:state="state"
		:map-to-guild-data="mapToGuildData"
		:aria-label="ts('guild_settings.modules.form_aria')"
		@error="onError"
	>
		<div class="grid grid-cols-1 gap-4 @xl:grid-cols-2 @4xl:grid-cols-3">
			<UFormField
				v-for="module in moduleCards"
				:key="module.section"
				:name="module.key"
				class="console-card flex flex-col"
				:ui="{ container: 'flex h-full flex-1 flex-col' }"
			>
				<div class="flex items-start justify-between gap-3">
					<span
						class="flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors duration-(--motion-base) ease-console"
						:class="
							isOn(module)
								? 'bg-primary/15 text-primary'
								: 'bg-base-content/8 text-muted'
						"
						aria-hidden="true"
					>
						<UIcon :name="module.icon" class="size-5.5" />
					</span>
					<ManaSwitch
						v-model="state[module.key]"
						:disabled="isLocked(module.key)"
						class="shrink-0"
						:aria-label="
							ts('guild_settings.modules.toggle_aria', {
								title: ts(module.labelKey),
							})
						"
					/>
				</div>
				<div
					class="mt-3 min-w-0 flex-1 transition-opacity duration-(--motion-base) ease-console"
					:class="{ 'opacity-60': !state[module.key] }"
				>
					<p class="flex flex-wrap items-center gap-2 text-base font-bold">
						{{ ts(module.labelKey) }}
						<DashboardNavBadge :slug="module.section" />
					</p>
					<p class="mt-1 text-[0.8125rem] leading-snug text-muted">
						{{ ts(module.descriptionKey) }}
					</p>
					<p
						v-if="module.noteKey"
						class="mt-2 flex items-start gap-1.5 text-xs leading-snug text-muted"
					>
						<UIcon
							name="lucide:info"
							class="mt-px size-3.5 shrink-0"
							aria-hidden="true"
						/>
						<span>{{ ts(module.noteKey) }}</span>
					</p>
				</div>
				<div class="mt-4 flex justify-end">
					<ManaButton
						variant="secondary"
						size="sm"
						:disabled="module.kind === 'switch' && !isOn(module)"
						@click="goToSection(module.section)"
					>
						{{
							module.kind === "switch" && !isOn(module)
								? ts("guild_settings.modules.enable_first")
								: ts("guild_settings.modules.configure")
						}}
					</ManaButton>
				</div>
			</UFormField>

			<section
				v-for="module in announcedModules"
				:key="module.slug"
				class="console-card flex flex-col"
				:aria-label="ts(module.labelKey)"
			>
				<div class="flex items-start justify-between gap-3">
					<span
						class="flex size-11 shrink-0 items-center justify-center rounded-lg bg-base-content/8 text-muted"
						aria-hidden="true"
					>
						<UIcon :name="module.icon" class="size-5.5" />
					</span>
					<UBadge color="neutral" variant="subtle" class="font-semibold">
						{{ ts("dashboard.coming_soon.badge") }}
					</UBadge>
				</div>
				<div class="mt-3 min-w-0 flex-1 opacity-60">
					<p class="text-base font-bold">{{ ts(module.labelKey) }}</p>
					<p
						v-if="module.descriptionKey"
						class="mt-1 text-[0.8125rem] leading-snug text-muted"
					>
						{{ ts(module.descriptionKey) }}
					</p>
				</div>
				<div class="mt-4 flex justify-end">
					<ManaButton variant="secondary" size="sm" @click="goToSection(module.slug)">
						{{ ts("dashboard.coming_soon.learn_more") }}
					</ManaButton>
				</div>
			</section>
		</div>
	</GuildSettingsForm>

	<!-- Staryl's modules: their switch is Staryl's, so it saves at once and is not counted above. -->
	<section class="flex flex-col gap-4" :aria-labelledby="externalHeadingId">
		<div>
			<h2 :id="externalHeadingId" class="text-[1.0625rem] font-semibold">
				{{ ts("guild_settings.modules.staryl_title") }}
			</h2>
			<p class="mt-1 text-[0.8125rem] text-muted">
				{{ ts("guild_settings.modules.staryl_subtitle") }}
			</p>
		</div>
		<div class="grid grid-cols-1 gap-4 @xl:grid-cols-2 @4xl:grid-cols-3">
			<GuildExternalModuleCard
				v-for="module in EXTERNAL_GUILD_MODULES"
				:key="module.key"
				:icon="module.icon"
				:title="ts(module.labelKey)"
				:description="ts(module.descriptionKey)"
				:service="module.service"
				:status="externalStatus[module.key]"
				:busy="externalBusy"
				@toggle="toggleExternal(module.key, $event)"
				@configure="goToSection(module.section)"
				@retry="social.refresh()"
			/>
		</div>
	</section>
</template>

<script setup lang="ts">
import type { GuildModuleDefinition, GuildModuleEntry } from "#shared/utils/guild-modules";
import type { ExternalModuleCardStatus } from "~/components/guild/ExternalModuleCard.vue";
import type { AutoChannelSlug } from "~/composables/useAutoChannels";
const { tc, ts } = useI18n();
const toast = useToast();
const { goToSection } = useDashboardNavigation();
const { guildSettings } = useGuildSettings();

const { mapToGuildData, onError, schema, state } = useSettingsForm({
	toggles: MODULE_SWITCH_KEYS,
});

interface ModuleCard {
	descriptionKey: string;
	icon: string;
	labelKey: string;
	/** A line under the description, for what the switch does not do yet. */
	noteKey?: string;
	section: string;
}

/** A module switched here: a flag of `Modules`, or the switch of its own table. */
interface SwitchModuleCard extends ModuleCard {
	kind: "switch";
	key: (typeof MODULE_SWITCH_KEYS)[number];
}

/** A module the bot sets up in Discord: switched on, it acts once it has what it needs. */
interface SetupModuleCard extends ModuleCard {
	kind: "setup";
	key: (typeof MODULE_SWITCH_KEYS)[number];
}

/** A module that is a list of channels, with a switch that stops them all. */
interface ListModuleCard extends ModuleCard {
	kind: "list";
	key: (typeof MODULE_SWITCH_KEYS)[number];
	section: AutoChannelSlug;
}

type AnyModuleCard = SwitchModuleCard | SetupModuleCard | ListModuleCard;

// In the order of the sidebar: the `Modules` flags, then the modules with a
// table of their own.
const moduleCards: AnyModuleCard[] = [
	...GUILD_MODULES.map(
		// No entry has a note today, so the entries' own type has no `noteKey`.
		(module: GuildModuleEntry & Pick<GuildModuleDefinition, "noteKey">): SwitchModuleCard => ({
			descriptionKey: module.descriptionKey,
			icon: module.icon,
			key: module.key,
			kind: "switch",
			labelKey: module.labelKey,
			noteKey: module.noteKey,
			section: module.section,
		}),
	),
	{
		descriptionKey: "guild_settings.modules.descriptions.reports",
		icon: "lucide:flag",
		key: "modulesReports",
		kind: "switch",
		labelKey: "dashboard.nav.reports",
		section: "reports",
	},
	{
		descriptionKey: "guild_settings.modules.descriptions.honeypot",
		icon: "lucide:hexagon",
		key: "modulesHoneypot",
		kind: "setup",
		labelKey: "dashboard.nav.honeypot",
		section: "honeypot",
	},
	{
		descriptionKey: "guild_settings.modules.descriptions.joinguard",
		icon: "lucide:shield-check",
		key: "joinGuardEnabled",
		kind: "switch",
		labelKey: "dashboard.nav.joinguard",
		section: "joinguard",
	},
	{
		descriptionKey: "guild_settings.modules.descriptions.antinuke",
		icon: "lucide:shield-alert",
		key: "antiNukeEnabled",
		kind: "switch",
		labelKey: "dashboard.nav.antinuke",
		section: "antinuke",
	},
	{
		descriptionKey: "guild_settings.modules.descriptions.antiraid",
		icon: "lucide:users-round",
		key: "antiRaidEnabled",
		kind: "switch",
		labelKey: "dashboard.nav.antiraid",
		section: "antiraid",
	},
	{
		descriptionKey: "guild_settings.modules.descriptions.onboarding",
		icon: "lucide:list-checks",
		key: "onboardingEnabled",
		kind: "switch",
		labelKey: "dashboard.nav.onboarding",
		section: "onboarding",
	},
	{
		descriptionKey: "guild_settings.modules.descriptions.appeals",
		icon: "lucide:scale",
		key: "appealsEnabled",
		kind: "switch",
		labelKey: "dashboard.nav.appeals",
		section: "appeals",
	},
	{
		descriptionKey: "guild_settings.modules.descriptions.autodelete",
		icon: "lucide:timer",
		key: "modulesAutodelete",
		kind: "list",
		labelKey: "dashboard.nav.autodelete",
		section: "autodelete",
	},
	{
		descriptionKey: "guild_settings.modules.descriptions.autopurge",
		icon: "lucide:eraser",
		key: "modulesAutopurge",
		kind: "list",
		labelKey: "dashboard.nav.autopurge",
		section: "autopurge",
	},
	{
		descriptionKey: "guild_settings.modules.descriptions.automessage",
		icon: "lucide:message-square-reply",
		key: "modulesAutomessage",
		kind: "list",
		labelKey: "dashboard.nav.automessage",
		section: "automessage",
	},
];

// The lists are read here for their counts; their sections share the cache.
const { activeGuildId } = useActiveGuild();
const lists = {
	autodelete: useAutoChannels("autodelete", activeGuildId),
	automessage: useAutoChannels("automessage", activeGuildId),
	autopurge: useAutoChannels("autopurge", activeGuildId),
} satisfies Record<AutoChannelSlug, { rows: Ref<readonly unknown[]> }>;

function isOn(module: AnyModuleCard): boolean {
	// The honeypot is the one module set up in Discord: it catches with a channel.
	if (module.kind === "setup") {
		return state[module.key] === true && Boolean(guildSettings.value?.honeypotChannel);
	}
	// Its channels do nothing while the switch is off.
	if (module.kind === "list") {
		return state[module.key] === true && lists[module.section].rows.value.length > 0;
	}
	return state[module.key] === true;
}

// Modules the bot has and the dashboard cannot configure yet.
const announcedModules = DASHBOARD_NAV.filter((item) => item.comingSoon);

const enabledCount = computed(() => countEnabledModules(state));

// The Anti-Nuke's switch is the owner's and the immune users': for anyone
// else it stays as it is, which Enable all and Disable all leave alone too.
const antiNuke = useAntiNukeAccess();

function isLocked(key: (typeof MODULE_SWITCH_KEYS)[number]): boolean {
	return key === "antiNukeEnabled" && !antiNuke.access.value.canEdit;
}

function setAll(enabled: boolean) {
	for (const key of MODULE_SWITCH_KEYS) {
		if (isLocked(key)) continue;
		state[key] = enabled;
	}
}

// The modules another service holds. Each key of the registry has its composable here.
const externalHeadingId = useId();
const social = useSocialModule(activeGuildId);

const externalStatus = computed<
	Record<(typeof EXTERNAL_GUILD_MODULES)[number]["key"], ExternalModuleCardStatus>
>(() => {
	const status = social.status.value;
	return {
		social:
			status.kind === "ready"
				? {
						kind: "ready",
						enabled: status.state.enabled,
						summary: tc(
							"guild_settings.modules.subscription_count",
							status.state.subscriptions.length + status.state.twitch.length,
						),
					}
				: status.kind === "not-installed"
					? { kind: "not-installed", inviteUrl: starylInviteURL(activeGuildId.value) }
					: status,
	};
});

const externalBusy = ref(false);

async function toggleExternal(
	_key: (typeof EXTERNAL_GUILD_MODULES)[number]["key"],
	enabled: boolean,
) {
	externalBusy.value = true;
	const result = await social.setEnabled(enabled);
	externalBusy.value = false;
	if (result.ok) return;

	toast.add({
		color: "error",
		description: ts(`guild_settings.social.errors.${result.code.replaceAll("-", "_")}`),
		icon: "heroicons:x-circle",
		title: ts("guild_settings.save_failed"),
	});
}
</script>

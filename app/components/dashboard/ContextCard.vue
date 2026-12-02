<template>
	<div class="context-card" role="region" :aria-label="ts('dashboard.phone.context_aria')">
		<span class="context-card-tile" aria-hidden="true">
			<UIcon :name="item?.icon ?? 'ic:round-dashboard'" class="size-5" />
		</span>
		<div class="min-w-0 flex-1">
			<p class="truncate text-[0.9375rem] leading-tight font-bold">
				{{ guildData?.name }}
			</p>
			<p class="truncate text-xs leading-tight text-muted">{{ summary }}</p>
		</div>
		<ManaSwitch
			v-if="moduleKey && isLoaded"
			:model-value="moduleOn"
			:aria-label="ts('guild_settings.modules.toggle_aria', { title: label })"
			@update:model-value="setModule"
		/>
		<ManaButton
			variant="icon-only"
			v-else-if="!moduleKey"
			data-testid="context-card-list"
			:aria-label="ts('dashboard.phone.back')"
			@click="openList"
			icon="ic:round-format-list-bulleted"
		/>
	</div>
</template>

<script setup lang="ts">
import type { GuildData } from "#server/database";

const { ts } = useI18n();
const { section } = useDashboardNavigation();
const { guildData } = useGuildData();
const { guildSettings, originalGuildSettings } = useGuildSettings();
const { removeChange, setGuildSettingsChanges } = useGuildSettingsChanges();
const { openList } = usePhoneScreen();

const item = computed(() => findDashboardNavItem(section.value));
const label = computed(() => ts(item.value?.labelKey ?? "dashboard.nav.overview"));

// The switch of the section's feature, the one its banner shows, when it has one.
const moduleKey = computed(() => item.value?.moduleKey ?? null);
// Until the saved settings are in, the switch and the summary would claim a
// module is off, and a flip would stage a change against nothing.
const isLoaded = computed(() => Object.keys(originalGuildSettings.value ?? {}).length > 0);
const moduleOn = computed(() =>
	moduleKey.value ? guildSettings.value?.[moduleKey.value] === true : false,
);

// A module that also needs a setting, as the honeypot needs its channel, does
// nothing while that setting is empty: the summary says off, as the sidebar does.
const moduleWorking = computed(() => {
	const requiredKey = item.value?.requiredKey;
	return (
		moduleOn.value && (requiredKey === undefined || Boolean(guildSettings.value?.[requiredKey]))
	);
});

const summary = computed(() => {
	if (!isLoaded.value) return label.value;
	if (moduleKey.value) {
		return moduleWorking.value
			? ts("dashboard.phone.module_on", { name: label.value })
			: ts("dashboard.phone.module_off", { name: label.value });
	}
	if (section.value === "" || section.value === "modules") {
		return ts("dashboard.phone.modules_on", {
			count: countEnabledModules(guildSettings.value),
			total: MODULE_SWITCH_KEYS.length,
		});
	}
	return label.value;
});

// Staged like the banner's switch: flipping it back to what is saved leaves nothing staged.
function setModule(on: boolean) {
	const key = moduleKey.value;
	if (!key || !isLoaded.value) return;
	if (originalGuildSettings.value?.[key] === on) {
		removeChange(key);
		return;
	}
	const changes: Partial<GuildData> = {};
	setGuildDataChange(changes, key, on);
	setGuildSettingsChanges(changes);
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

/* Floats over the foot of the page, as the account card does over the list.
   Its corners are the phone's card radius (`console-card`, 0.75rem) and the
   tile's follow from it, so the square tile is not hugged by a half-round edge.
   A phone's alone: from `sm` up the sidebar names the server and the page's
   banner carries the switch. Hidden here, as this rule's `flex` would win over
   a `sm:hidden` the parent passes. */
.context-card {
	@apply absolute inset-x-2.5 bottom-2.5 z-10 flex items-center gap-3 rounded-xl py-2.5 pr-3 pl-2.5 sm:hidden;
	background-color: var(--console-solid);
	border: 1px solid var(--console-border);
	box-shadow:
		0 8px 24px oklch(0% 0 0 / 0.28),
		0 2px 6px oklch(0% 0 0 / 0.2);
	padding-bottom: calc(0.625rem + env(safe-area-inset-bottom));
}

.context-card-tile {
	@apply flex size-10 shrink-0 items-center justify-center rounded-lg text-primary;
	background-color: oklch(from var(--color-primary) l c h / 0.15);
}
</style>

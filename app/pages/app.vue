<template>
	<main class="flex min-h-0 flex-1 flex-col">
		<ManaHeaderBar class="console-header" :topic="navbarSubtitle">
			<template #title>
				<UButton
					class="sm:hidden"
					color="neutral"
					variant="ghost"
					size="lg"
					icon="ic:round-arrow-back-ios-new"
					:aria-label="ts('dashboard.phone.back')"
					@click="openList"
				/>
				<!-- Focused when a phone opens the page, so it is announced. -->
				<ManaText
					as="h1"
					tabindex="-1"
					variant="heading-sm/semibold"
					color="text-strong"
					class="mana-header-bar-title min-w-0 truncate"
				>
					{{ navbarTitle }}
				</ManaText>
			</template>
		</ManaHeaderBar>

		<!-- The Home's appeals: the member's own cases, a page of the Home. -->
		<ClientOnly v-if="!activeGuildId && homePage === 'appeals'">
			<DashboardMyAppeals :guild-id="appealGuildId" />
		</ClientOnly>
		<!-- The Home is a conversation: it scrolls its own log above the footer. -->
		<ClientOnly v-else-if="!activeGuildId">
			<DashboardDirectMessageThread>
				<template #notice>
					<DashboardServersNotice />
				</template>
			</DashboardDirectMessageThread>
		</ClientOnly>
		<div v-else class="console-content">
			<ClientOnly>
				<!-- Keyed, so each section that opens rises in; its skeleton does not. A container, so
				     a section lays itself out by the width of the page, which the sidebar narrows, and
				     not by the window's. -->
				<div
					:key="sectionKey"
					class="@container flex flex-col gap-5"
					:class="{ 'console-section': isGuildLoaded }"
				>
					<DashboardSkeleton v-if="!isGuildLoaded" :kind="skeletonKind" />
					<GuildLogsPanel v-else-if="isLogsSection" />
					<component
						:is="renderComponent"
						v-else
						:key="`${activeGuildId}:${section}`"
						v-bind="sectionProps"
					/>
				</div>
				<template #fallback>
					<DashboardSkeleton :kind="skeletonKind" />
				</template>
			</ClientOnly>
		</div>

		<!-- A server with no settings yet is set up in a dialog over whatever is open. -->
		<ClientOnly>
			<GuildSetupWizard v-if="activeGuildId" />
		</ClientOnly>
	</main>
</template>

<script setup lang="ts">
import type { Component } from "vue";
import { DashboardSkeleton } from "#components";
import { isChunkLoadError } from "#shared/utils/stale-build";
import * as Sentry from "@sentry/nuxt";

definePageMeta({
	// The bot's direct message of a ban, a mute or a timeout links a member to
	// `/app/appeal/<server>`, which opens the Home on their appeals. The server
	// is optional only because Vue Router warns of an alias with a param its
	// record lacks; `/app/appeal` alone opens the appeals too. `/appeal/<server>`
	// is the link of the messages the bot sent before.
	alias: ["/app/appeal/:guild(\\d{17,20})?", "/appeal/:guild(\\d{17,20})?"],
	auth: "user",
	layout: "dashboard",
	path: "/app",
});

const { ts } = useI18n();
const toast = useToast();
const { guildData } = useGuildData();
const { guildSettings } = useGuildSettings();
const { activeGuildId, section } = useDashboardNavigation();
const { openList } = usePhoneScreen();

const {
	data: commands,
	refresh: refreshCommands,
	error: commandsError,
} = useCommands({ immediate: false });
const {
	data: languages,
	refresh: refreshLanguages,
	error: languagesError,
} = useLanguages({ immediate: false });

// The layout fetches the server and its settings; until both are in, the
// section is drawn as a skeleton of its own shape.
const isGuildLoaded = computed(
	() =>
		!!guildData.value &&
		Object.keys(guildData.value).length > 0 &&
		!!guildSettings.value &&
		Object.keys(guildSettings.value).length > 0,
);
const skeletonKind = computed(() => dashboardSkeletonKind(section.value));
const sectionKey = computed(
	() => `${activeGuildId.value}:${section.value}:${isGuildLoaded.value ? "ready" : "loading"}`,
);

// A section's code is loaded on its first opening; the skeleton stands in for
// it when that takes a moment.
// A tab left open across a deployment asks for a chunk the server no longer
// has: Nuxt's own chunk reload only covers router navigations, so without this
// the skeleton would stay on screen for good.
const { $staleBuild } = useNuxtApp();
function sectionComponent(loader: () => Promise<Component>, kind: DashboardSkeletonKind) {
	return defineAsyncComponent({
		delay: 150,
		loader,
		loadingComponent: h(DashboardSkeleton, { kind }),
		onError(error, _retry, fail) {
			if (isChunkLoadError(error)) void $staleBuild.recover("chunk");
			fail();
		},
	});
}

// Pre-define async components outside of computed to avoid re-creating
// wrapper instances on every reactive update, which would unmount/remount.
const asyncComponentMap: Record<string, ReturnType<typeof defineAsyncComponent>> = {
	access: sectionComponent(() => import("~/components/guild/settings/Access.vue"), "form"),
	antinuke: sectionComponent(() => import("~/components/guild/settings/AntiNuke.vue"), "form"),
	antiraid: sectionComponent(() => import("~/components/guild/settings/AntiRaid.vue"), "form"),
	appeals: sectionComponent(() => import("~/components/guild/settings/Appeals.vue"), "form"),
	autodelete: sectionComponent(
		() => import("~/components/guild/settings/AutoDelete.vue"),
		"table",
	),
	automessage: sectionComponent(
		() => import("~/components/guild/settings/AutoMessage.vue"),
		"form",
	),
	automod: sectionComponent(() => import("~/components/guild/settings/Automod.vue"), "table"),
	autopurge: sectionComponent(() => import("~/components/guild/settings/AutoPurge.vue"), "table"),
	channels: sectionComponent(() => import("~/components/guild/settings/Channels.vue"), "form"),
	commands: sectionComponent(() => import("~/components/guild/settings/Commands.vue"), "form"),
	errors: sectionComponent(() => import("~/components/guild/settings/Errors.vue"), "table"),
	moderation: sectionComponent(
		() => import("~/components/guild/settings/Moderation.vue"),
		"form",
	),
	honeypot: sectionComponent(() => import("~/components/guild/settings/Honeypot.vue"), "form"),
	joinguard: sectionComponent(() => import("~/components/guild/settings/JoinGuard.vue"), "form"),
	modules: sectionComponent(() => import("~/components/guild/settings/Modules.vue"), "modules"),
	onboarding: sectionComponent(
		() => import("~/components/guild/settings/Onboarding.vue"),
		"form",
	),
	reports: sectionComponent(() => import("~/components/guild/settings/Reports.vue"), "form"),
	roles: sectionComponent(() => import("~/components/guild/settings/Roles.vue"), "form"),
	social: sectionComponent(() => import("~/components/guild/settings/Social.vue"), "table"),
	statistics: sectionComponent(
		() => import("~/components/guild/settings/Statistics.vue"),
		"overview",
	),
};
const comingSoonComponent = defineAsyncComponent(
	() => import("~/components/dashboard/ComingSoon.vue"),
);
const defaultComponent = sectionComponent(
	() => import("~/components/guild/settings/General.vue"),
	"overview",
);

const isLogsSection = computed(() => section.value === "logs");
const renderComponent = computed(() => {
	if (findDashboardNavItem(section.value)?.comingSoon) {
		return comingSoonComponent;
	}
	return asyncComponentMap[section.value] ?? defaultComponent;
});

// The navbar and the document title read like the sidebar.
const sectionLabel = computed(() => {
	const item = findDashboardNavItem(section.value);
	return ts(item?.labelKey ?? "dashboard.nav.overview");
});
// Each section declares only the data it reads, so it is handed only that.
const sectionProps = computed(() => {
	if (renderComponent.value === defaultComponent) {
		return { languages: languages.value };
	}
	return section.value === "commands" ? { commands: commands.value } : {};
});

const { thread, page: homePage, appealGuildId } = useDirectMessages();

// The link of the bot opens the Home on the appeals, with its server listed.
const route = useRoute();
if (/^(?:\/app)?\/appeal(?:\/|$)/.test(route.path)) {
	const appealLink = useAppealLink();
	appealLink.open("guild" in route.params ? route.params.guild : undefined);
	onMounted(appealLink.showPage);
}

const homeTitle = computed(() =>
	homePage.value === "appeals"
		? ts("dashboard.my_appeals.title")
		: (thread.value?.name ?? ts("dashboard.dm.title")),
);
const navbarTitle = computed(() => (activeGuildId.value ? sectionLabel.value : homeTitle.value));
const navbarSubtitle = computed(() => {
	if (activeGuildId.value) return guildData.value?.name;
	return homePage.value === "appeals"
		? ts("dashboard.my_appeals.subtitle")
		: ts("dashboard.dm.direct_message");
});
const title = computed(() => {
	if (activeGuildId.value) return `${sectionLabel.value} · ${guildData.value?.name ?? ""}`;
	return homePage.value === "appeals"
		? navbarTitle.value
		: `${navbarTitle.value} · ${ts("dashboard.dm.title")}`;
});

// Fetch only the data required by the active section.
// Channels / Events / Roles do not use commands or languages, so we skip
// the network round-trips entirely.
watch(
	[activeGuildId, section],
	([guildId, currentSection]) => {
		if (!guildId) {
			return;
		}
		const sectionName = currentSection || "general";
		Sentry.metrics.count("dashboard.section.view", 1, {
			attributes: { section: sectionName, guild_id: guildId },
		});
		Sentry.addBreadcrumb({
			category: "navigation",
			message: `Dashboard section: ${sectionName}`,
			level: "info",
		});

		switch (currentSection) {
			case "": {
				void Sentry.startSpan({ name: "dashboard.fetch.languages", op: "ui.fetch" }, () =>
					refreshLanguages(),
				);
				break;
			}
			case "commands": {
				void Sentry.startSpan({ name: "dashboard.fetch.commands", op: "ui.fetch" }, () =>
					refreshCommands(),
				);
				break;
			}
			default: {
				break;
			}
		}
	},
	{ immediate: true },
);

watch([commandsError, languagesError], ([commandsErr, languagesErr]) => {
	if (commandsErr) {
		Sentry.metrics.count("dashboard.fetch.error", 1, {
			attributes: { type: "commands" },
		});
		toast.add({
			closeIcon: "heroicons:x-mark",
			color: "error",
			description: commandsErr.message || ts("guild_manage.commands_unavailable_description"),
			duration: 3000,
			icon: "heroicons:exclamation-triangle",
			title: ts("guild_manage.commands_unavailable_title"),
		});
		log.error({
			tag: "wolfstar:dashboard",
			message: "Error fetching commands",
			error: commandsErr.message,
		});
	}

	if (languagesErr) {
		Sentry.metrics.count("dashboard.fetch.error", 1, {
			attributes: { type: "languages" },
		});
		toast.add({
			closeIcon: "heroicons:x-mark",
			color: "error",
			description:
				languagesErr.message || ts("guild_manage.languages_unavailable_description"),
			duration: 3000,
			icon: "heroicons:exclamation-triangle",
			title: ts("guild_manage.languages_unavailable_title"),
		});
		log.error({
			tag: "wolfstar:dashboard",
			message: "Error fetching languages",
			error: languagesErr.message,
		});
	}
});

useSeoMeta({
	title: () => title.value,
});
</script>

<style scoped>
@reference "@/assets/css/main.css";

/* Mana's header bar; a phone's is a little taller, with the back button in it. */
.console-header {
	@variant max-sm {
		--mana-header-height: 3.25rem;
		@apply pl-2;
	}
}

/* On a phone the page leaves room to scroll clear of the floating context card. */
.console-content {
	@apply min-h-0 flex-1 overflow-y-auto p-3.5 pb-24 sm:p-5.5;
}

/* A section's blocks rise in one after the other, the first four apart and the
   rest together: the page is readable before the last one lands. A skeleton
   that stands in while a section's code loads stays still. */
.console-section > :deep(:not([aria-busy="true"])) {
	animation: console-section-in var(--motion-enter) var(--ease-console) backwards;
}

.console-section > :deep(:nth-child(2)) {
	animation-delay: 30ms;
}

.console-section > :deep(:nth-child(3)) {
	animation-delay: 60ms;
}

.console-section > :deep(:nth-child(n + 4)) {
	animation-delay: 90ms;
}
</style>

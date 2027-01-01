import type { AppealQuestion } from "#shared/utils/appeal-forms";
import type { AppealPage } from "#shared/utils/my-appeals";
import type { VueWrapper } from "@vue/test-utils";
import {
	AppCustomThemeEditor,
	AppCustomThemePanel,
	AppFooter,
	AppHeader,
	AppHeaderAuth,
	AppHeaderAuthSkeleton,
	AppLogoMark,
	AppStarylLogoMark,
	AppPreferences,
	BlogPageActions,
	BlogReadingProgress,
	UpdatesCategoryNav,
	UpdatesChangelogTimeline,
	UpdatesPostCard,
	ConsentManager,
	ConsentSettingsDialog,
	FeedbackModal,

	// #region Wolfstar components
	WolfstarCommandsSection,
	WolfstarCommandsShowcase,
	WolfstarCtaSection,
	WolfstarDashboardSection,
	WolfstarHeroSection,
	WolfstarModerationShowcase,
	WolfstarModerationShowcaseSection,
	WolfstarProductProofSection,
	// #endregion

	// #region Discord components
	DiscordChannelHeader,
	DiscordChannelInfo,
	DiscordChannelWelcome,
	DiscordChat,
	DiscordChatMessageComposer,
	DiscordEmbed,
	DiscordInvite,
	DiscordMention,
	DiscordMemberList,
	DiscordMessage,
	DiscordMessages,
	DiscordRole,
	DiscordChatInputCommand,
	DiscordChatInputCommandSuggestion,
	DiscordChatInputCommandMatched,
	DiscordChatInputCommandSuggestions,
	DiscordAppLauncher,
	DiscordStringSelectMenu,

	// #endregion

	DashboardContextCard,
	DashboardDirectMessageThread,
	DashboardDirectMessages,
	DashboardMyAppealDialog,
	DashboardMyAppeals,
	DashboardPageHeader,
	DashboardBuildInfo,
	DashboardSidebar,
	DashboardSkeleton,
	ErrorPage,
	SectionBoundary,
	OauthStatusPanel,
	GuildAntinukeIncidents,
	GuildAntinukePolicyCard,
	GuildAppealsEmojiPicker,
	GuildAppealsFormEditor,
	GuildAppealsQueue,
	GuildAppealsForms,
	GuildAuditChanges,
	GuildAutomodDurationInput,
	GuildAutomodWordsEditor,
	GuildVerificationAllowList,
	GuildVerificationFlaggedRoles,
	GuildVerificationTrustCheck,
	GuildVerificationNotices,
	GuildVerificationQueue,
	GuildVerificationRuleCard,
	GuildVerificationRuleEditor,
	GuildVerificationRules,
	GuildCommandsRuleEditor,
	GuildCommandsRuleList,
	GuildCasesArchiveForm,
	GuildCasesDeleteConfirm,
	GuildCasesDetail,
	GuildCasesEditForm,
	GuildMemberPicker,
	GuildExternalModuleCard,
	GuildServerRail,
	GuildSettingsAccess,
	GuildSettingsAntiNuke,
	GuildSettingsAntiRaid,
	GuildSettingsAppeals,
	GuildSettingsAutoDelete,
	GuildSettingsAutoMessage,
	GuildSettingsAutomod,
	GuildSettingsAutoPurge,
	GuildSettingsDisabledCommands,
	GuildSettingsHoneypot,
	GuildSettingsVerification,
	GuildSettingsLogsBulkChannel,
	GuildSettingsLogsSelectionBar,
	GuildSettingsModeration,
	GuildSettingsReports,
	GuildReportsQueue,
	GuildModerationWarnThresholds,
	GuildVerificationConflict,
	GuildVerificationStageEditor,
	GuildSettingsSection,
	GuildSettingsSocial,
	GuildSetupWizard,
	GuildSettingsToggleRow,
	GuildStatisticsDailyChart,
	IconsApp,
	IconsWolfstar,
	ManaAppShell,
	ManaAppSidebar,
	ManaComboBox,
	ManaHeaderBar,
	ManaSelect,
	ManaMobileChatInput,
	ManaNavigationStack,
	ManaNumberInput,
	ManaRadioGroup,
	ManaNavigatorHeader,
	ManaUserDock,
	ManaBadge,
	ManaButton,
	ManaModal,
	ManaSwitch,
	ManaTabs,
	ManaTextInput,
	SectionHeader,
	SelectChips,
	Separator,
	VerifyStage,
	VerifyTrustMeter,

	// #region Staryl components
	StarylCommandsSection,
	StarylCommandsShowcase,
	StarylCtaSection,
	StarylHeroSection,
	StarylNotificationShowcase,
	StarylSetupSection,
	StarylSocialNotification,
	StarylProductProofSection,
	// #endregion
	UChart,
} from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount } from "@vue/test-utils";
import { HttpResponse, http } from "msw";
import { createError } from "nuxt/app";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import VerifyPage from "~/pages/verify/[guild].vue";
import { activityChart, activityDays } from "~/utils/activity-chart";
import {
	MOCK_ANNOUNCEMENTS,
	MOCK_APP_INVITE,
	MOCK_COMPONENTS_V2,
} from "~~/test/mocks/announcements";
import { MOCK_AUDIT_ENTRY, MOCK_MODERATION_ENTRY } from "~~/test/mocks/auditLogs";
import { createMockOauthFlattenedGuild, createMockRole } from "~~/test/mocks/discord";
import { createMockGuildData } from "~~/test/mocks/guildData";
import {
	createMockVerificationStage,
	createMockVerificationStagesState,
} from "~~/test/mocks/verification";
import { errorResponse, exactPath, jsonResolver, server } from "~~/test/nuxt/msw";
import { runAxe } from "./utils/axe";

const inviteUrl =
	"https://discord.com/oauth2/authorize?client_id=test&permissions=0&scope=bot%20applications.commands";

// Stub used when auditing AppHeader so the header doesn't depend on the lazy auth
// dropdown's async session fetch. The stub keeps an accessible name so it doesn't
// introduce its own violations; AppHeaderAuth is audited separately with the real
// component below.
const SignInStub = {
	template: `<button type="button" aria-label="Sign in with Discord">Sign in</button>`,
};

function mountAppHeader() {
	return mountSuspended(AppHeader, {
		global: { stubs: { AppHeaderAuth: SignInStub, LazyAppHeaderAuth: SignInStub } },
	});
}

// A component left mounted by a failed audit would stay in the document of the next.
enableAutoUnmount(afterEach);

describe("component accessibility audits", () => {
	describe("Cookie consent", () => {
		it("should have no accessibility violations for the consent notice", async () => {
			const { isConsentGiven } = useCookieControl();
			isConsentGiven.value = undefined;
			const component = await mountSuspended(ConsentManager);
			await vi.waitFor(() => expect(component.find("section").exists()).toBe(true));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
			component.unmount();
		});

		it("should have no accessibility violations for the cookie settings dialog", async () => {
			const { isModalActive } = useCookieControl();
			isModalActive.value = true;
			const component = await mountSuspended(ConsentSettingsDialog, {
				attachTo: document.body,
			});
			await vi.waitFor(() =>
				expect(document.querySelector('[role="dialog"] [role="switch"]')).not.toBeNull(),
			);
			const panel = document.querySelector('[role="dialog"]');
			const results = await runAxe(component, { include: panel ? [panel] : [] });
			expect(results.violations).toEqual([]);
			isModalActive.value = false;
			component.unmount();
		});
	});

	describe("Feedback dialog", () => {
		it("should have no accessibility violations for the open feedback dialog", async () => {
			const component = await mountSuspended(FeedbackModal, {
				props: { open: true },
				attachTo: document.body,
			});
			await vi.waitFor(
				() => expect(document.querySelector('[role="dialog"] form')).not.toBeNull(),
				{
					timeout: 15_000,
				},
			);
			const panel = document.querySelector('[role="dialog"]');
			const results = await runAxe(component, { include: panel ? [panel] : [] });
			expect(results.violations).toEqual([]);
			component.unmount();
		}, 30_000);
	});

	describe("UChart of the overview", () => {
		it("is one named image, with the counts of every day in its label", async () => {
			const days = ["Mon", "Tue", "Wed"].map((label, index) => ({
				count: index * 2,
				key: `2026-10-${8 + index}`,
				label,
			}));
			const component = await mountSuspended(UChart, {
				props: {
					"aria-label": "Mon 0, Tue 2, Wed 4",
					"definition": activityChart(days, String),
					"height": 180,
					"tooltip": false,
					"type": "bar",
				},
			});
			await nextTick();

			expect(component.find("[aria-label='Mon 0, Tue 2, Wed 4']").exists()).toBe(true);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildStatisticsDailyChart", () => {
		it("is a named chart with every day in a table, for a long window too", async () => {
			const days = activityDays(
				Array.from(
					{ length: 30 },
					(_, index) => `2026-11-${String(index + 1).padStart(2, "0")}`,
				),
				Array.from({ length: 30 }, (_, index) => index % 4),
				{ format: "date", locale: "en-US" },
			);
			const component = await mountSuspended(GuildStatisticsDailyChart, {
				props: {
					countHeader: "Cases",
					dayHeader: "Day",
					days,
					formatCount: String,
					summary: "Cases per day: the busiest day is Nov 4, with 3.",
					title: "Cases per day",
					total: "45 cases",
					values: false,
				},
			});
			await nextTick();

			expect(component.findAll("tbody tr")).toHaveLength(30);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("Mana components", () => {
		it("ManaButton, with text and icon-only, has no accessibility violations", async () => {
			const component = await mountSuspended({
				components: { ManaButton },
				template: `<div>
					<ManaButton text="Save" />
					<ManaButton variant="icon-only" icon="ph:gear" aria-label="Settings" />
				</div>`,
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("ManaBadge, as NEW and BETA, has no accessibility violations", async () => {
			const component = await mountSuspended({
				components: { ManaBadge },
				template: `<div>
					<ManaBadge variant="critical">New</ManaBadge>
					<ManaBadge variant="primary">Beta</ManaBadge>
				</div>`,
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("ManaSwitch and ManaTextInput, in their fields, have no accessibility violations", async () => {
			const component = await mountSuspended({
				components: { ManaSwitch, ManaTextInput },
				template: `<div>
					<ManaSwitch :model-value="true" label="Moderation" description="Warns and bans." />
					<ManaTextInput model-value="" label="Name" error-message="Too short" clearable />
				</div>`,
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("ManaAppShell, with resizable panels, has no accessibility violations", async () => {
			const component = await mountSuspended(ManaAppShell, {
				attachTo: document.body,
				props: { resizableSidebar: true, resizableAside: true },
				slots: {
					sidebar: () => h("nav", { "aria-label": "Sections" }, "sidebar"),
					default: () => h("p", "content"),
					aside: () => h("div", "inspector"),
				},
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
			component.unmount();
		});

		it("ManaSelect, closed and open, has no accessibility violations", async () => {
			const component = await mountSuspended(
				{
					components: { ManaSelect },
					setup: () => ({
						items: [
							{ label: "All", value: null },
							{ label: "Open", value: "open" },
							{ disabled: true, label: "Archived", value: "archived" },
						],
					}),
					template: `<ManaSelect :items="items" model-value="open" aria-label="Status" />`,
				},
				{ attachTo: document.body },
			);
			expect((await runAxe(component)).violations).toEqual([]);

			component.get("button[role='combobox']").element.dispatchEvent(
				new PointerEvent("pointerdown", {
					bubbles: true,
					button: 0,
					pointerType: "mouse",
				}),
			);
			await vi.waitFor(() => {
				expect(document.querySelectorAll("[role='option']")).toHaveLength(3);
			});
			const listbox = document.querySelector<HTMLElement>("[role='listbox']");
			if (!listbox) throw new Error("expected the list of options");
			expect((await runAxe(listbox)).violations).toEqual([]);
			component.unmount();
		});

		it("ManaNavigatorHeader and ManaMobileChatInput have no accessibility violations", async () => {
			const component = await mountSuspended({
				components: { ManaMobileChatInput, ManaNavigatorHeader },
				template: `<div>
					<ManaNavigatorHeader back="button" :back-badge="99" title="Design Team" subtitle="2 Online" status-dot title-chevron />
					<ManaMobileChatInput label="Message composer" placeholder="Message Design Team" floating />
					<ManaMobileChatInput label="Message composer" model-value="hello" autocomplete aria-controls="none" :aria-expanded="false" />
				</div>`,
			});
			expect((await runAxe(component)).violations).toEqual([]);
		});

		it("ManaNavigationStack, with a page over its root, has no accessibility violations", async () => {
			const component = await mountSuspended({
				components: { ManaNavigationStack },
				setup: () => ({
					stack: [
						{ id: "list", title: "Settings" },
						{ id: "appearance", title: "Appearance" },
					],
				}),
				template: `<div style="height: 400px"><ManaNavigationStack :initial-stack="stack" root-action="close">
					<template #screen="{ entry }"><p>{{ entry.id }}</p></template>
				</ManaNavigationStack></div>`,
			});
			expect((await runAxe(component)).violations).toEqual([]);
		});

		it("ManaNumberInput, labelled and at the end of its range, has no accessibility violations", async () => {
			const component = await mountSuspended({
				components: { ManaNumberInput },
				template: `<ManaNumberInput :model-value="20" :min="5" :max="20" label="Count" />`,
			});
			expect((await runAxe(component)).violations).toEqual([]);
		});

		it("ManaComboBox, single and multiple, has no accessibility violations", async () => {
			const component = await mountSuspended({
				components: { ManaComboBox },
				template: `<div>
					<ManaComboBox model-value="a" aria-label="Channel" clearable :items="[
						{ value: 'a', label: 'general', group: 'Text' },
						{ value: 'b', label: 'stage', group: 'Voice' },
					]" />
					<ManaComboBox :model-value="['a', 'b']" multiple aria-label="Ignored channels" :items="[
						{ value: 'a', label: 'general' },
						{ value: 'b', label: 'stage' },
					]" />
				</div>`,
			});
			expect((await runAxe(component)).violations).toEqual([]);
		});

		it("ManaRadioGroup, as cards with a legend, has no accessibility violations", async () => {
			const component = await mountSuspended({
				components: { ManaRadioGroup },
				template: `<ManaRadioGroup model-value="b" legend="Action" variant="card" orientation="horizontal" :items="[
					{ value: 'a', label: 'Ban', description: 'Removes the member.' },
					{ value: 'b', label: 'Kick' },
					{ value: 'c', label: 'Mute', disabled: true },
				]" />`,
			});
			expect((await runAxe(component)).violations).toEqual([]);
		});

		it("ManaUserDock has no accessibility violations", async () => {
			const component = await mountSuspended({
				components: { ManaUserDock },
				template: `<ManaUserDock name="RedStar" username="redstar071" status-text="Online" status="online" profile-label="User settings for RedStar">
					<template #controls><button type="button" class="mana-user-dock-ctrl-btn" aria-label="Settings">S</button></template>
				</ManaUserDock>`,
			});
			expect((await runAxe(component)).violations).toEqual([]);
		});

		it("ManaAppSidebar and ManaHeaderBar have no accessibility violations", async () => {
			const component = await mountSuspended({
				components: { ManaAppSidebar, ManaHeaderBar },
				setup: () => ({
					groups: [
						{
							id: "top",
							items: [{ id: "overview", label: "Overview", icon: "ic:round-home" }],
						},
						{
							collapsible: true,
							id: "views",
							items: [{ id: "team", label: "Team" }],
							label: "Views",
						},
					],
				}),
				template: `<div>
					<ManaAppSidebar :groups="groups" active-id="overview" label="Sections" searchable search-placeholder="Find a section" />
					<ManaHeaderBar title="Overview" topic="WolfStar HQ" />
				</div>`,
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("ManaTabs has no accessibility violations", async () => {
			const component = await mountSuspended(ManaTabs, {
				props: {
					items: [
						{ id: "general", label: "General" },
						{ id: "roles", label: "Roles", count: 3 },
					],
					modelValue: "general",
					ariaLabel: "Sections",
				},
				slots: { panel: "<p>General settings</p>" },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("ManaModal has no accessibility violations", async () => {
			const component = await mountSuspended(ManaModal, {
				props: { open: true, title: "Unsaved changes" },
				slots: { default: "<p>Leave without saving?</p>" },
				attachTo: document.body,
			});
			const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
			expect(dialog).not.toBeNull();
			const results = await runAxe(dialog ?? document.body);
			expect(results.violations).toEqual([]);
			component.unmount();
		});

		it("SelectChips' picker dialog has no accessibility violations", async () => {
			const component = await mountSuspended(SelectChips, {
				props: {
					label: "Ignored channels",
					kind: "channel",
					modelValue: ["2"],
					options: [
						{ label: "rules", value: "1" },
						{ group: "Information", label: "welcome", value: "2" },
						{ group: "Information", label: "announcements", value: "3" },
					],
				},
				attachTo: document.body,
			});
			await component.find(".select-chips-add").trigger("click");
			await vi.waitFor(() =>
				expect(
					document.querySelectorAll('[role="dialog"] input[type="checkbox"]'),
				).toHaveLength(3),
			);
			const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
			const results = await runAxe(dialog ?? document.body);
			expect(results.violations).toEqual([]);
			component.unmount();
		});

		it("SelectChips' member dialog has no accessibility violations", async () => {
			const component = await mountSuspended(SelectChips, {
				props: {
					label: "Members",
					kind: "member",
					remote: true,
					query: "st",
					modelValue: ["1"],
					resolved: [{ label: "Stella", value: "1", note: "@stella", avatar: "/a.png" }],
					options: [
						{ label: "Stella", value: "1", note: "@stella", avatar: "/a.png" },
						{ label: "Stan", value: "2", note: "@stan", avatar: "/b.png" },
					],
				},
				attachTo: document.body,
			});
			await component.find(".select-chips-add").trigger("click");
			await vi.waitFor(() =>
				expect(
					document.querySelectorAll('[role="dialog"] input[type="checkbox"]'),
				).toHaveLength(2),
			);
			const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
			const results = await runAxe(dialog ?? document.body);
			expect(results.violations).toEqual([]);
			component.unmount();
		});
	});

	describe("Discord components", () => {
		describe("DiscordMessages", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(DiscordMessages, {
					slots: { default: "<p>Hello world</p>" },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordChannelHeader", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(DiscordChannelHeader, {
					props: {
						name: "mod-commands",
						type: "text",
						topic: "WolfStar moderation commands — try a slash command below.",
						searchPlaceholder: "Search",
						onlineCount: 19,
						notificationCount: 48,
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordChannelInfo", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(DiscordChannelInfo, {
					props: {
						name: "mod-commands",
						online: [
							{
								id: "wolfstar",
								name: "WolfStar",
								role: "Moderation",
								description: "/help",
								app: true,
								verified: true,
								color: "oklch(57.74% 0.2091 273.85)",
								pinned: true,
							},
						],
						offline: [{ id: "stella", name: "Stella" }],
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordChannelWelcome", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(DiscordChannelWelcome, {
					props: {
						channelName: "mod-commands",
						date: "July 16, 2026",
						dateTime: "2026-07-16",
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordChat", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(DiscordChat, {
					props: {
						channelName: "mod-commands",
						date: "July 16, 2026",
						messages: [
							{
								id: "message-1",
								author: "wolfstar",
								content: "Saved all changes.",
								timestamp: "Today at 15:49",
							},
						],
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordMemberList", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(DiscordMemberList, {
					props: {
						online: [
							{
								id: "wolfstar",
								name: "WolfStar",
								role: "Moderation",
								description: "/help",
								app: true,
								verified: true,
								color: "oklch(57.74% 0.2091 273.85)",
								pinned: true,
							},
							{
								id: "redstar",
								name: "RedStar",
								presence: "dnd",
								avatar: "/avatars/redstar.png",
								rowBackground:
									"linear-gradient(90deg, oklch(42% 0.16 305 / 0.55), transparent)",
							},
						],
						offline: [{ id: "stella", name: "Stella" }],
						showRoles: true,
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordMessage", () => {
			it("should have no accessibility violations with basic message", async () => {
				const component = await mountSuspended(DiscordMessage, {
					props: { name: "wolfstar" },
					slots: { default: "Hello, this is a test message." },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});

			it("should have no accessibility violations with ephemeral message", async () => {
				const component = await mountSuspended(DiscordMessage, {
					props: { name: "wolfstar", ephemeral: true },
					slots: { default: "Only you can see this." },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});

			it("should have no accessibility violations with command context", async () => {
				const component = await mountSuspended(DiscordMessage, {
					props: {
						name: "wolfstar",
						reply: { kind: "command", user: "stella", commandName: "help" },
					},
					slots: { default: "Here is your help response." },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});

			it("should have no accessibility violations with message reply context", async () => {
				const component = await mountSuspended(DiscordMessage, {
					props: {
						name: "wolfstar",
						reply: {
							kind: "message",
							user: "stella",
							content: "Can someone help me with moderation?",
						},
					},
					slots: { default: "Sure, here is how to get started." },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordEmbed", () => {
			it("should have no accessibility violations with title only", async () => {
				const component = await mountSuspended(DiscordEmbed, {
					props: { title: "Embed Title" },
					slots: { default: "<p>Embed content here</p>" },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});

			it("should have no accessibility violations with author and footer", async () => {
				const component = await mountSuspended(DiscordEmbed, {
					props: {
						title: "Moderation Log",
						color: "#FF0000",
						author: { name: "WolfStar" },
						footer: { text: "WolfStar Moderation" },
						timestamp: new Date("2024-06-01T12:00:00Z"),
					},
					slots: { default: "<p>User was warned.</p>" },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordMention", () => {
			it("should have no accessibility violations with mention kind", async () => {
				const component = await mountSuspended(DiscordMention, {
					props: { kind: "mention" },
					slots: { default: "everyone" },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});

			it("should have no accessibility violations with app kind", async () => {
				const component = await mountSuspended(DiscordMention, {
					props: { kind: "app" },
					slots: { default: "WolfStar" },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});

			it("should have no accessibility violations with an avatar", async () => {
				const component = await mountSuspended(DiscordMention, {
					props: { kind: "mention", avatar: "/avatars/baddie.png" },
					slots: { default: "baddie" },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordRole", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(DiscordRole, {
					props: { color: "#5865F2" },
					slots: { default: "Moderator" },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordChatInputCommand", () => {
			it("should have no accessibility violations with composed variant", async () => {
				const component = await mountSuspended(DiscordChatInputCommand, {
					props: {
						name: "warn",
						options: [
							{ name: "member", value: "@baddie", focused: true },
							{ name: "reason", description: "Reason for the warning" },
						],
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordChatInputCommandSuggestion", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended({
					components: { DiscordChatInputCommandSuggestion },
					template: `
						<div role="listbox" aria-label="Slash command suggestions">
							<DiscordChatInputCommandSuggestion
								name="warn"
								description="Warn a member"
								:active="true"
							/>
						</div>
					`,
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordChatInputCommandMatched", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended({
					components: { DiscordChatInputCommandMatched },
					template: `
						<div role="listbox" aria-label="Matched slash commands">
							<DiscordChatInputCommandMatched
								name="ban"
								:options="[
									{ name: 'user', value: 'baddie' },
									{ name: 'reason', value: 'repeated infractions', focused: true },
								]"
								:active="true"
							/>
						</div>
					`,
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordChatInputCommandSuggestions", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended({
					components: {
						DiscordChatInputCommandSuggestion,
						DiscordChatInputCommandMatched,
						DiscordChatInputCommandSuggestions,
					},
					template: `
						<DiscordChatInputCommandSuggestions prefix="/war">
							<template #frequently-used>
								<DiscordChatInputCommandSuggestion
									name="warn"
									description="Warn a member"
								/>
							</template>
							<template #matched>
								<DiscordChatInputCommandMatched
									name="warn"
									:options="[
										{ name: 'user', value: 'baddie' },
										{ name: 'reason', value: 'spam', focused: true },
									]"
									:active="true"
								/>
							</template>
						</DiscordChatInputCommandSuggestions>
					`,
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordChatMessageComposer", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(DiscordChatMessageComposer, {
					props: { channelName: "mod-commands", layout: "default" },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});

			it("should have no accessibility violations in the narrow layout", async () => {
				const component = await mountSuspended(DiscordChatMessageComposer, {
					props: { channelName: "mod-commands", layout: "narrow", appsOpen: true },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordAppLauncher", () => {
			// The launcher is modal: unmount it, or the rest of the page stays inert.
			it("should have no accessibility violations on the main view", async () => {
				const component = await mountSuspended(DiscordAppLauncher, {
					props: { open: true },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
				component.unmount();
			});

			it("should have no accessibility violations on a list view", async () => {
				const component = await mountSuspended(DiscordAppLauncher, {
					props: { open: true },
				});
				const viewMore = component
					.findAll("button")
					.find((button) => button.text().includes("View More"));
				await viewMore?.trigger("click");
				expect(component.find("button[aria-label='Back to Apps']").exists()).toBe(true);
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
				component.unmount();
			});
		});

		describe("DiscordStringSelectMenu", () => {
			const selectOptions = [
				{
					value: "prefix",
					label: "Root / Prefix",
					emoji: "ph:gear-six-fill",
					description: "Currently at: Root / Prefix",
				},
				{
					value: "language",
					label: "Root / Language",
					emoji: "ph:gear-six-fill",
					description: "Currently at: Root / Language",
				},
			];

			it("should have no accessibility violations when closed", async () => {
				const component = await mountSuspended(DiscordStringSelectMenu, {
					props: { options: selectOptions, ariaLabel: "Configuration category" },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});

			it("should have no accessibility violations when open", async () => {
				const component = await mountSuspended(DiscordStringSelectMenu, {
					props: { options: selectOptions, ariaLabel: "Configuration category" },
					attachTo: document.body,
				});
				const trigger = component.find("button[role='combobox']");
				(trigger.element as HTMLElement).focus();
				await trigger.trigger("keydown", { key: "Enter" });
				await nextTick();
				await new Promise((resolve) => requestAnimationFrame(resolve));
				await nextTick();
				expect(trigger.attributes("aria-expanded")).toBe("true");
				// The panel opens inside the component, so the audit holds the trigger and the
				// list. Reka UI hides the trigger while the list is open, and the trigger leaves
				// the tab order meanwhile, so axe finds no hidden focusable element.
				expect(component.find("[role='listbox']").exists()).toBe(true);
				const results = await runAxe(component);
				component.unmount();
				expect(results.violations).toEqual([]);
			});
		});

		describe("DiscordInvite", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(DiscordInvite, {
					props: { link: "/join", online: 150, members: 3000 },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});

			it("should have no accessibility violations with zero counts", async () => {
				const component = await mountSuspended(DiscordInvite, {
					props: { link: "/join" },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});
	});

	describe("Updates", () => {
		it("should have no accessibility violations for the changelog timeline", async () => {
			const component = await mountSuspended(UpdatesChangelogTimeline, {
				props: {
					entries: [
						{
							date: "2026-08-25",
							description: "Both bot landing pages got a visual pass.",
							kind: "improved",
							path: "/changelog/homepage-redesign",
							title: "Redesigned homepages",
						},
						{
							date: "2026-08-24",
							description: "The callback page could claim your session was missing.",
							kind: "fixed",
							path: "/changelog/oauth-session-fix",
							title: "Fixed a false session error",
						},
					],
				},
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("should have no accessibility violations for a post card", async () => {
			const component = await mountSuspended(UpdatesPostCard, {
				props: {
					post: {
						authors: [{ name: "RedStar" }],
						category: "Release",
						date: "2026-10-12",
						description: "Notes, a honeypot channel, and settings export.",
						image: "/logo.svg",
						path: "/blog/wolfstar-v7-alpha",
						readingTime: 3,
						title: "The alpha is live",
					},
				},
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("should have no accessibility violations for the category links", async () => {
			const component = await mountSuspended(UpdatesCategoryNav, {
				props: {
					active: "release",
					links: [
						{ label: "All", to: "/updates", value: "all" },
						{ label: "Releases", to: "/updates?category=release", value: "release" },
					],
				},
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("Blog post", () => {
		it("should have no accessibility violations for the copy page actions", async () => {
			const component = await mountSuspended(BlogPageActions, {
				route: "/blog/wolfstar-v7-alpha",
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("should have no accessibility violations for the reading progress", async () => {
			const component = await mountSuspended(BlogReadingProgress, {
				props: { readingTime: 4 },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("Separator", () => {
		it("should have no accessibility violations with horizontal orientation", async () => {
			const component = await mountSuspended(Separator, {
				props: { orientation: "horizontal" },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("should have no accessibility violations with vertical orientation", async () => {
			const component = await mountSuspended(Separator, {
				props: { orientation: "vertical" },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildSettingsSection", () => {
		it("should have no accessibility violations with title", async () => {
			const component = await mountSuspended(GuildSettingsSection, {
				props: { title: "General settings" },
				slots: { default: "<p>Settings content</p>" },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("should have no accessibility violations without title", async () => {
			const component = await mountSuspended(GuildSettingsSection, {
				slots: { default: "<p>Content without heading</p>" },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("should have no accessibility violations with custom heading level", async () => {
			const component = await mountSuspended(GuildSettingsSection, {
				props: { title: "Sub Section", headingLevel: "h3" },
				slots: { default: "<p>Sub section content</p>" },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildAutomodDurationInput", () => {
		it("should have no accessibility violations", async () => {
			const component = await mountSuspended(GuildAutomodDurationInput, {
				props: { label: "Duration", modelValue: 600_000 },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildAutomodWordsEditor", () => {
		it("should have no accessibility violations with words", async () => {
			const component = await mountSuspended(GuildAutomodWordsEditor, {
				props: { modelValue: ["bad", "*bad*", "parola*"] },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("should have no accessibility violations when empty", async () => {
			const component = await mountSuspended(GuildAutomodWordsEditor, {
				props: { modelValue: [] },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildSettingsToggleRow", () => {
		it("should have no accessibility violations", async () => {
			const component = await mountSuspended(GuildSettingsToggleRow, {
				props: {
					description: "Opens a moderation case when a member is banned by hand.",
					modelValue: true,
					name: "moderationTrackBans",
					title: "Track manual bans",
				},
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildSettingsLogsBulkChannel", () => {
		it("should have no accessibility violations", async () => {
			const component = await mountSuspended(GuildSettingsLogsBulkChannel, {
				props: {
					help: "Sets the channel of every log in this group.",
					keys: ["logsRoleCreate", "logsRoleUpdate"],
					label: "All Roles logs",
					values: { logsRoleCreate: "234567890123456789", logsRoleUpdate: null },
				},
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildSettingsLogsSelectionBar", () => {
		it("should have no accessibility violations", async () => {
			const component = await mountSuspended(GuildSettingsLogsSelectionBar, {
				props: {
					keys: ["logsMessageDelete", "logsRoleCreate"],
					values: { logsMessageDelete: null, logsRoleCreate: null },
				},
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildServerRail", () => {
		it("should have no accessibility violations", async () => {
			const component = await mountSuspended(GuildServerRail, {
				props: {
					currentGuildId: "222222222222222222",
					guilds: [
						createMockOauthFlattenedGuild({ id: "111111111111111111", name: "Alpha" }),
						createMockOauthFlattenedGuild({ id: "222222222222222222", name: "Beta" }),
					],
				},
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("DashboardSidebar", () => {
		it("should have no accessibility violations", async () => {
			useActiveGuild().selectGuild("123456789012345678");
			useGuildData().setGuildData(
				createMockOauthFlattenedGuild({ id: "123456789012345678", name: "WolfStar HQ" }),
			);
			const component = await mountSuspended(DashboardSidebar);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("DashboardBuildInfo", () => {
		it("should have no accessibility violations", async () => {
			const component = await mountSuspended(DashboardBuildInfo);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("DashboardDirectMessages", () => {
		it("should have no accessibility violations", async () => {
			const component = await mountSuspended(DashboardDirectMessages);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("DashboardDirectMessageThread", () => {
		it("should have no accessibility violations with posts and an app's card", async () => {
			server.use(
				http.get("/api/announcements/wolfstar", () =>
					HttpResponse.json([
						MOCK_ANNOUNCEMENTS[0],
						{
							...MOCK_ANNOUNCEMENTS[1],
							apps: [MOCK_APP_INVITE],
							components: MOCK_COMPONENTS_V2,
						},
					]),
				),
			);
			clearNuxtState(["dm:posts", "dm:status"]);
			useDirectMessages().openThread("wolfstar");
			const component = await mountSuspended(DashboardDirectMessageThread);
			// The two posts, and the app's card inside the second.
			await vi.waitFor(() => expect(component.findAll('[role="article"]')).toHaveLength(2));
			expect(component.text()).toContain("WolfStar Alpha");
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("DashboardSkeleton", () => {
		it.each(["overview", "modules", "table", "form"] as const)(
			"should have no accessibility violations as a %s",
			async (kind) => {
				const component = await mountSuspended(DashboardSkeleton, { props: { kind } });
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			},
		);
	});

	describe("GuildSetupWizard", () => {
		it("should have no accessibility violations on each step", async () => {
			localStorage.clear();
			useActiveGuild().selectGuild("123456789012345678");
			useGuildData().setGuildData(
				createMockOauthFlattenedGuild({
					id: "123456789012345678",
					name: "Pixel Parlor",
					setupPending: true,
				}),
			);
			useGuildSettings().setGuildSettings(createMockGuildData("123456789012345678"));
			const component = await mountSuspended(GuildSetupWizard, { attachTo: document.body });
			await vi.waitFor(() =>
				expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
			);
			const setup = useGuildSetup();

			for (const step of [1, 2, 3, 5]) {
				setup.goTo(step);
				await nextTick();
				const panel = document.querySelector('[role="dialog"]');
				const results = await runAxe(component, { include: panel ? [panel] : [] });
				expect(results.violations).toEqual([]);
			}
		});
	});

	describe("GuildMemberPicker", () => {
		const GUILD_ID = "123456789012345678";

		it("should have no accessibility violations with a member who left", async () => {
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/members/search`, () => HttpResponse.json([])),
			);
			const component = await mountSuspended(GuildMemberPicker, {
				props: { ids: ["200000000000000099"], guildId: GUILD_ID, label: "Members" },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildSettingsAccess", () => {
		const GUILD_ID = "123456789012345678";

		it("should have no accessibility violations with legacy nodes", async () => {
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/members/search`, () => HttpResponse.json([])),
			);
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			useGuildSettings().setGuildSettings(
				createMockGuildData(GUILD_ID, {
					permissionsRoles: [
						{ id: "300000000000000001", allow: ["settings"], deny: [] },
						{ id: "300000000000000002", allow: ["Moderation.*"], deny: [] },
					],
					permissionsUsers: [
						{ id: "200000000000000001", allow: [], deny: [], dashboard: "allow" },
					],
				}),
			);
			const component = await mountSuspended(GuildSettingsAccess);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("Anti-Nuke", () => {
		const GUILD_ID = "123456789012345678";
		const EXECUTOR = "200000000000000001";
		const policy = {
			category: "Members",
			duration: 3600,
			enabled: true,
			isDefault: false,
			punishment: "Timeout",
			threshold: 5,
			window: 60,
		} as const;
		const actions = {
			restore: async () => ({ ok: true as const, value: policy }),
			save: async () => ({ ok: true as const, value: policy }),
		};

		function openGuild() {
			clearNuxtData();
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/antinuke/policies`, () =>
					HttpResponse.json([policy, { ...policy, category: "Roles", isDefault: true }]),
				),
			);
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/antinuke/incidents`, () =>
					HttpResponse.json({
						incidents: [
							{
								actionCount: 12,
								caseId: null,
								category: "Channels",
								createdAt: "2026-12-04T10:00:00.000Z",
								detail: null,
								entries: [
									{
										action: 12,
										at: 1_796_000_000_000,
										id: "e1",
										targetId: null,
										targetName: "general",
									},
								],
								executorId: EXECUTOR,
								id: "10",
								outcome: "Punished",
								punishment: "Ban",
								resolution: null,
								resolvedAt: null,
								resolvedBy: null,
								takenRoles: [],
							},
						],
						members: {
							[EXECUTOR]: { avatarUrl: null, displayName: "Raider", id: EXECUTOR },
						},
						nextBefore: null,
					}),
				),
			);
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/members/search`, () => HttpResponse.json([])),
			);
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			useGuildSettings().setGuildSettings(
				createMockGuildData(GUILD_ID, { antiNukeEnabled: true }),
			);
		}

		it("GuildSettingsAntiNuke has no accessibility violations for a user who cannot edit", async () => {
			openGuild();
			const component = await mountSuspended(GuildSettingsAntiNuke);
			await vi.waitFor(() => expect(component.text()).toContain("Raider"));
			await vi.waitFor(() => expect(component.text()).toContain("Members"));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("GuildAntinukePolicyCard has no accessibility violations while it can be edited", async () => {
			const component = await mountSuspended(GuildAntinukePolicyCard, {
				props: { actions, canEdit: true, policy },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("GuildAntinukePolicyCard has no accessibility violations while it is read only", async () => {
			const component = await mountSuspended(GuildAntinukePolicyCard, {
				props: { actions, canEdit: false, policy: { ...policy, isDefault: true } },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("GuildAntinukeIncidents has no accessibility violations with an incident", async () => {
			openGuild();
			const component = await mountSuspended(GuildAntinukeIncidents);
			await vi.waitFor(() => expect(component.text()).toContain("Raider"));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildSettingsDisabledCommands", () => {
		const GUILD_ID = "123456789012345678";

		it("should have no accessibility violations with the row of every command", async () => {
			clearNuxtData();
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/command-permissions`, () =>
					HttpResponse.json({
						applicationId: "500000000000000001",
						commands: [
							{
								id: "600000000000000001",
								name: "ban",
								command: "ban",
								category: "Moderation",
								description: "Ban a member",
							},
						],
						permissions: {
							"600000000000000001": [
								{ id: "300000000000000001", type: 1, permission: true },
							],
						},
						snapshot: "x",
						authorization: { scopeGranted: true, manageGuild: true, manageRoles: true },
					}),
				),
			);
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			useGuildSettings().setGuildSettings(
				createMockGuildData(GUILD_ID, {
					commandsRestrictions: [
						{ command: "ban", allowedRoles: ["300000000000000001"] },
						{ format: 2 },
					],
				}),
			);
			const component = await mountSuspended(GuildSettingsDisabledCommands, {
				props: {
					commands: [
						{
							category: "Moderation",
							description: "Ban a member",
							extendedHelp: {},
							guarded: false,
							name: "ban",
							permissionLevel: 5,
							preconditions: { entries: [], mode: 0, runCondition: 0 },
						},
					],
				},
			});
			await vi.waitFor(() => expect(component.text()).toContain("Also in Discord"));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
			component.unmount();
		});
	});

	describe("GuildCommandsRuleList", () => {
		it("should have no accessibility violations", async () => {
			useGuildData().setGuildData(
				createMockOauthFlattenedGuild({ id: "123456789012345678" }),
			);
			const component = await mountSuspended(GuildCommandsRuleList, {
				props: {
					rules: [
						{
							command: "Moderation.*",
							allowedChannels: ["333333333333333333"],
							ignoredChannels: [],
							allowedRoles: ["300000000000000001"],
							ignoredRoles: ["123456789012345678"],
							allowedUsers: [],
							ignoredUsers: [],
						},
					],
				},
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildCommandsRuleEditor", () => {
		const GUILD_ID = "123456789012345678";
		const APP_ID = "500000000000000001";

		function withDiscord(scopeGranted: boolean, registered: boolean) {
			clearNuxtData();
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/command-permissions`, () =>
					HttpResponse.json({
						applicationId: APP_ID,
						commands: [
							{
								id: registered ? "600000000000000001" : null,
								name: "archive",
								command: "archive",
								category: "Moderation",
								description: "Archive",
							},
						],
						// Not the rule as stored: the editor says so.
						permissions: {
							"600000000000000001": [
								{ id: "300000000000000002", type: 1, permission: true },
							],
							[APP_ID]: [{ id: "333333333333333333", type: 3, permission: false }],
						},
						snapshot: "x",
						authorization: { scopeGranted, manageGuild: true, manageRoles: true },
					}),
				),
			);
		}

		function withRule(target: string) {
			server.use(
				http.get(exactPath(`/api/guilds/${GUILD_ID}/command-rules/${target}`), () =>
					HttpResponse.json({
						command: target,
						enabled: true,
						onlyAllowed: true,
						rule: {
							command: target,
							allowedChannels: ["333333333333333333"],
							ignoredChannels: [],
							allowedRoles: ["300000000000000002"],
							ignoredRoles: ["300000000000000001"],
							allowedUsers: ["200000000000000001"],
							ignoredUsers: [],
						},
						revision: 1,
					}),
				),
			);
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/members/search`, () => HttpResponse.json([])),
			);
		}

		async function auditOpenEditor(
			props: Pick<
				InstanceType<typeof GuildCommandsRuleEditor>["$props"],
				"command" | "inherited"
			>,
			waitFor: string,
		) {
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			const component = await mountSuspended(GuildCommandsRuleEditor, {
				props: { open: true, ...props },
				attachTo: document.body,
			});
			// Another spec may have left its own dialog open: take this editor's
			const editorDialog = () =>
				[...document.querySelectorAll('[role="dialog"]')].find((dialog) =>
					dialog.textContent?.includes(waitFor),
				);
			await vi.waitFor(() => expect(editorDialog()).toBeDefined());
			const panel = editorDialog();
			const results = await runAxe(component, { include: panel ? [panel] : [] });
			component.unmount();
			return results.violations;
		}

		const archive = {
			name: "archive",
			label: "archive",
			category: "Moderation",
			description: "Save and read the recent messages of members.",
			subCategory: null,
		};

		it.each([
			["also in Discord, differently", true, true, "are not these rules"],
			["registered nowhere in Discord", true, false, "Not registered with Discord here"],
		])(
			"should have no accessibility violations %s",
			async (_state, scopeGranted, registered, waitFor) => {
				withDiscord(scopeGranted, registered);
				withRule("archive");
				const violations = await auditOpenEditor(
					{
						command: archive,
						inherited: [
							{
								command: "Moderation.*",
								allowedChannels: [],
								ignoredChannels: ["333333333333333333"],
								allowedRoles: [],
								ignoredRoles: [GUILD_ID],
								allowedUsers: [],
								ignoredUsers: [],
							},
						],
					},
					waitFor,
				);
				expect(violations).toEqual([]);
			},
		);

		it("should have no accessibility violations for every command, waiting for the scope", async () => {
			withDiscord(false, true);
			withRule("*");
			expect(
				await auditOpenEditor({ command: "*" }, "Discord uses these for every command"),
			).toEqual([]);
		});
	});

	describe("GuildSettingsAutomod", () => {
		it("should have no accessibility violations", async () => {
			const GUILD_ID = "123456789012345678";
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			useGuildSettings().setGuildSettings(createMockGuildData(GUILD_ID));
			const component = await mountSuspended(GuildSettingsAutomod, {
				global: { stubs: { GuildAutomodRules: true } },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildSettingsHoneypot", () => {
		const GUILD_ID = "123456789012345678";

		it.each([
			["set up", { honeypotChannel: "234567890123456789" }],
			["not set up", {}],
			["switched off", { modulesHoneypot: false }],
		])("should have no accessibility violations while %s", async (_state, settings) => {
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			useGuildSettings().setGuildSettings(createMockGuildData(GUILD_ID, settings));
			const component = await mountSuspended(GuildSettingsHoneypot);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildSettingsAntiRaid", () => {
		const GUILD_ID = "123456789012345678";

		it.each([
			["switched off", {}],
			["on with both notices", { antiRaidEnabled: true, antiRaidLockdown: true }],
			[
				"on and ready",
				{
					antiRaidEnabled: true,
					verificationEnabled: true,
					moderationLockdownChannels: ["234567890123456789"],
				},
			],
		])("should have no accessibility violations while %s", async (_state, settings) => {
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			useGuildSettings().setGuildSettings(createMockGuildData(GUILD_ID, settings));
			const component = await mountSuspended(GuildSettingsAntiRaid);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildSettingsReports", () => {
		const GUILD_ID = "123456789012345678";

		it.each([
			["switched off", { modulesReports: false }],
			["switched on", { modulesReports: true }],
		])("should have no accessibility violations while %s", async (_state, settings) => {
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			useGuildSettings().setGuildSettings(createMockGuildData(GUILD_ID, settings));
			const component = await mountSuspended(GuildSettingsReports);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildSettingsModeration", () => {
		it("should have no accessibility violations with a command response set", async () => {
			const GUILD_ID = "123456789012345678";
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			useGuildSettings().setGuildSettings(
				createMockGuildData(GUILD_ID, { messagesResponseBan: "{user} was banned." }),
			);
			const component = await mountSuspended(GuildSettingsModeration, {
				global: { stubs: { GuildModerationWarnThresholds: true, GuildReportsQueue: true } },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildModerationWarnThresholds", () => {
		it("should have no accessibility violations with thresholds set", async () => {
			const GUILD_ID = "123456789012345678";
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/warn-thresholds`, () =>
					HttpResponse.json([
						{ action: "Mute", count: 3, duration: 1800, period: 0 },
						{ action: "Ban", count: 5, duration: null, period: 604_800 },
					]),
				),
			);
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			useGuildSettings().setGuildSettings(createMockGuildData(GUILD_ID));
			const component = await mountSuspended(GuildModerationWarnThresholds);
			await vi.waitFor(() => expect(component.findAll("tbody tr")).toHaveLength(2));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildSettingsAppeals", () => {
		it("should have no accessibility violations with the appeals on", async () => {
			const GUILD_ID = "123456789012345678";
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			useGuildSettings().setGuildSettings(
				createMockGuildData(GUILD_ID, { appealsEnabled: true, appealsThread: "private" }),
			);
			const component = await mountSuspended(GuildSettingsAppeals, {
				global: { stubs: { GuildAppealsForms: true, GuildAppealsQueue: true } },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("should have no accessibility violations with the appeals off", async () => {
			const GUILD_ID = "123456789012345678";
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			useGuildSettings().setGuildSettings(
				createMockGuildData(GUILD_ID, { appealsEnabled: false }),
			);
			const component = await mountSuspended(GuildSettingsAppeals, {
				global: { stubs: { GuildAppealsForms: true, GuildAppealsQueue: true } },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("Verification", () => {
		const GUILD_ID = "123456789012345670";
		const ROLE_ID = "300000000000000001";
		const now = Date.now();
		const rule = {
			accountAgeMax: 7 * 86_400,
			alertChannelId: null,
			createdAt: now,
			defaultAvatar: true,
			directMessage: true,
			enabled: true,
			generatedName: false,
			hardAction: null,
			id: "r1",
			name: "Fresh accounts",
			nameContains: null,
			roleId: ROLE_ID,
			verify: true,
			unverifiedBot: false,
		} as const;
		const entry = {
			accountCreatedAt: now - 5 * 86_400_000,
			caseId: null,
			createdAt: now - 3_600_000,
			defaultAvatar: true,
			expiresAt: null,
			flagged: true,
			generatedName: true,
			id: "c1",
			linkedAccounts: 0,
			member: { avatarUrl: null, displayName: "Sunny", id: "111", username: "sunny.art" },
			moderator: null,
			resolution: null,
			resolvedAt: null,
			ruleId: "r1",
			ruleName: "Fresh accounts",
			stageName: "Trust check",
			status: "Waiting",
			trust: 1,
		} as const;
		const queuePage = {
			counts: { all: 2, Banned: 0, Failed: 0, Kicked: 0, Verified: 1, Waiting: 1 },
			entries: [
				entry,
				{
					...entry,
					id: "c2",
					resolution: "Stages",
					status: "Verified",
					trust: 2,
				},
			],
			nextCursor: "c2",
			waiting: 1,
		};

		function openGuild(settings: Record<string, unknown> = {}) {
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/verification/rules`, () =>
					HttpResponse.json({
						rules: [
							rule,
							{
								...rule,
								enabled: false,
								id: "r2",
								name: "Bots",
								hardAction: "Kick",
								roleId: null,
								verify: false,
							},
						],
					}),
				),
			);
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/verification/members`, () =>
					HttpResponse.json(queuePage),
				),
			);
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/members/search`, () => HttpResponse.json([])),
			);
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/verification`, () =>
					HttpResponse.json(createMockVerificationStagesState()),
				),
			);
			useActiveGuild().selectGuild(GUILD_ID);
			useState("app:verification-tab").value = "rules";
			useGuildData().setGuildData(
				createMockOauthFlattenedGuild({
					id: GUILD_ID,
					roles: [createMockRole({ id: ROLE_ID, name: "Quarantine" })],
				}),
			);
			useGuildSettings().setGuildSettings(
				createMockGuildData(GUILD_ID, {
					verificationEnabled: true,
					verificationAllowedUsers: ["200000000000000099"],
					...settings,
				}),
			);
		}

		async function openTab(component: VueWrapper, name: string) {
			const tab = component
				.findAll('[role="tab"]')
				.find((item) => item.text().startsWith(name));
			expect(tab, `the ${name} tab`).toBeDefined();
			await tab?.trigger("click");
		}

		it("GuildSettingsVerification has no accessibility violations while on", async () => {
			openGuild();
			const component = await mountSuspended(GuildSettingsVerification);
			await vi.waitFor(() => expect(component.text()).toContain("Fresh accounts"));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("GuildSettingsVerification has no accessibility violations on the Stages tab", async () => {
			openGuild();
			const component = await mountSuspended(GuildSettingsVerification);
			await openTab(component, "Stages");
			await vi.waitFor(() => expect(component.text()).toContain("No stage yet"));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("GuildSettingsVerification has no accessibility violations on the Queue tab", async () => {
			openGuild();
			const component = await mountSuspended(GuildSettingsVerification);
			await openTab(component, "Queue");
			await vi.waitFor(() => expect(component.text()).toContain("@sunny.art"));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("GuildSettingsVerification has no accessibility violations while off", async () => {
			openGuild({ verificationEnabled: false });
			const component = await mountSuspended(GuildSettingsVerification);
			// Switched off, the tabs stay on view.
			await vi.waitFor(() => expect(component.text()).toContain("Fresh accounts"));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("GuildVerificationRules has no accessibility violations", async () => {
			openGuild();
			const component = await mountSuspended(GuildVerificationRules);
			await vi.waitFor(() => expect(component.text()).toContain("Bots"));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("GuildVerificationRuleCard has no accessibility violations", async () => {
			openGuild();
			const component = await mountSuspended(GuildVerificationRuleCard, { props: { rule } });
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("GuildVerificationRuleEditor has no accessibility violations while open", async () => {
			openGuild();
			const component = await mountSuspended(GuildVerificationRuleEditor, {
				attachTo: document.body,
				props: {
					canHold: false,
					errorCode: "limit",
					guild: createMockOauthFlattenedGuild({ id: GUILD_ID }),
					open: true,
					rule,
				},
			});
			await vi.waitFor(() =>
				expect(document.querySelector('[role="dialog"] form')).not.toBeNull(),
			);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
			component.unmount();
		});

		it("GuildVerificationTrustCheck has no accessibility violations", async () => {
			openGuild();
			const component = await mountSuspended(GuildVerificationTrustCheck);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("GuildVerificationFlaggedRoles has no accessibility violations", async () => {
			openGuild({ verificationPendingRole: ROLE_ID });
			const component = await mountSuspended(GuildVerificationFlaggedRoles);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("VerifyStage has no accessibility violations below the minimum trust", async () => {
			const component = await mountSuspended(VerifyStage, {
				props: {
					guildName: "WolfStar HQ",
					pass: { code: "trust", state: "refused" },
					refreshing: false,
					signingIn: false,
					step: {
						captcha: false,
						captchaSiteKey: null,
						expiresAt: now + 3_600_000,
						kind: "trust",
						memberRowId: "9",
						minimumTrust: 2,
						needsConnections: true,
						stageId: "4",
						stageName: "Trust check",
						trust: { level: 1, linkedAccounts: 0, missing: ["linkedAccount"] },
					},
				},
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("GuildVerificationAllowList has no accessibility violations", async () => {
			openGuild({ verificationAllowedRoles: [ROLE_ID] });
			const component = await mountSuspended(GuildVerificationAllowList);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("GuildVerificationNotices has no accessibility violations", async () => {
			openGuild({ verificationDirectMessageContent: "{server} checks new accounts." });
			const component = await mountSuspended(GuildVerificationNotices);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("GuildVerificationQueue has no accessibility violations with a request in flight", async () => {
			openGuild();
			const queue = useVerificationQueue({ filter: "all", guildId: GUILD_ID });
			await vi.waitFor(() => expect(queue.entries.value).toHaveLength(2));
			queue.rowRequests.value = { c1: { kind: "Verify", state: "sending" } };
			const component = await mountSuspended(GuildVerificationQueue, {
				props: { filter: "all", queue },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("VerifyTrustMeter has no accessibility violations", async () => {
			const component = await mountSuspended(VerifyTrustMeter, {
				props: { level: 1, minimum: 2 },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("the verification page has no accessibility violations for a visitor", async () => {
			server.use(
				http.get(`/api/verify/${GUILD_ID}`, () =>
					errorResponse({ statusCode: 401, statusMessage: "Unauthorized" }),
				),
			);
			const component = await mountSuspended(VerifyPage, { route: `/verify/${GUILD_ID}` });
			await vi.waitFor(() => expect(component.text()).toContain("Sign in with Discord"));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("the stages of the Verification", () => {
		const GUILD_ID = "123456789012345671";
		const ROLE_ID = "300000000000000002";
		const stage = createMockVerificationStage({
			answers: ["yes"],
			challenge: "Question",
			failureAction: "Timeout",
			failureTimeout: 600,
			id: "2",
			name: "Server rules",
			position: 1,
			question: "Did you read the rules?",
			roleId: ROLE_ID,
			trigger: "NativeOnboarding",
		});

		function openGuild() {
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/verification`, () =>
					HttpResponse.json(
						createMockVerificationStagesState({
							blockers: [
								{ code: "communityOff", stageIds: ["2"] },
								{
									channelId: "400000000000000001",
									code: "logPermissions",
									missing: ["SendMessages"],
								},
							],
							stages: [
								createMockVerificationStage({ failureAction: "Kick", id: "1" }),
								stage,
								createMockVerificationStage({
									enabled: false,
									id: "3",
									name: "Quick check",
									position: 2,
								}),
							],
							week: { failed: 11, passed: 148, waiting: 3 },
							weekByStage: { "1": { failed: 9, passed: 131, waiting: 3 } },
						}),
					),
				),
			);
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/verification/members`, () =>
					HttpResponse.json({
						counts: {
							all: 0,
							Banned: 0,
							Failed: 0,
							Kicked: 0,
							Verified: 0,
							Waiting: 0,
						},
						entries: [],
						nextCursor: null,
						waiting: 0,
					}),
				),
			);
			useActiveGuild().selectGuild(GUILD_ID);
			useState("app:verification-tab").value = "stages";
			useGuildData().setGuildData(
				createMockOauthFlattenedGuild({
					id: GUILD_ID,
					roles: [createMockRole({ id: ROLE_ID, name: "Member" })],
				}),
			);
			useGuildSettings().setGuildSettings(
				createMockGuildData(GUILD_ID, { verificationEnabled: true }),
			);
		}

		it("GuildSettingsVerification has no accessibility violations with stages and blockers", async () => {
			openGuild();
			const component = await mountSuspended(GuildSettingsVerification);
			await vi.waitFor(() => expect(component.text()).toContain("Server rules"));
			expect(component.text()).toContain("What needs fixing");
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("GuildVerificationStageEditor has no accessibility violations while open", async () => {
			openGuild();
			const component = await mountSuspended(GuildVerificationStageEditor, {
				attachTo: document.body,
				props: {
					errorMessage:
						"Another stage has that name, whatever its case. Pick another name.",
					guild: createMockOauthFlattenedGuild({ id: GUILD_ID }),
					open: true,
					stage,
				},
			});
			await vi.waitFor(() =>
				expect(document.querySelector('[role="dialog"] form')).not.toBeNull(),
			);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
			component.unmount();
		});

		it("GuildVerificationConflict has no accessibility violations", async () => {
			const component = await mountSuspended(GuildVerificationConflict, {
				props: { stagesModule: { reload: () => Promise.resolve() } },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildAppealsForms", () => {
		it("should have no accessibility violations with two forms", async () => {
			const GUILD_ID = "123456789012345679";
			const question = {
				id: "why",
				kind: "text",
				label: "Why?",
				long: true,
				maxLength: 1000,
				required: true,
			};
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/appeals/forms`, () =>
					HttpResponse.json([
						{
							id: "1",
							guildId: GUILD_ID,
							name: "Ban appeal",
							description: "For bans only.",
							icon: "🔨",
							enabled: true,
							lockReason: null,
							types: [0],
							requiredRoles: [],
							restrictedRoles: [],
							questions: [question],
							position: 0,
						},
						{
							id: "2",
							guildId: GUILD_ID,
							name: "Mute appeal",
							description: null,
							icon: null,
							enabled: false,
							lockReason: "Closed for the week.",
							types: [],
							requiredRoles: [],
							restrictedRoles: [],
							questions: [question],
							position: 1,
						},
					]),
				),
			);
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			const component = await mountSuspended(GuildAppealsForms);
			await vi.waitFor(() => expect(component.text()).toContain("Mute appeal"));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildAppealsQueue", () => {
		it("should have no accessibility violations with a pending and a decided appeal", async () => {
			const GUILD_ID = "123456789012345680";
			const user = { id: "111111111111111111", displayName: "alt_account", avatar: null };
			server.use(
				http.get(
					`/api/guilds/${GUILD_ID}/appeals`,
					jsonResolver(() => ({
						entries: [
							{
								id: "1",
								caseId: 42,
								caseType: "Ban",
								formName: "Ban appeal",
								user,
								status: "pending",
								answers: [
									{
										questionId: "a",
										label: "What happened?",
										value: "That was my brother.",
									},
									{
										questionId: "b",
										label: "What will change?",
										value: "I changed my password.",
									},
								],
								reason: null,
								reviewer: null,
								createdAt: "2026-11-04T10:02:00.000Z",
								decidedAt: null,
							},
							{
								id: "2",
								caseId: 46,
								caseType: "Timeout",
								formName: null,
								user: {
									...user,
									id: "222222222222222222",
									displayName: "loud_user",
								},
								status: "denied",
								answers: [
									{
										questionId: "a",
										label: "Why?",
										value: "I was hyped for the event.",
									},
								],
								reason: "Too soon.",
								reviewer: {
									...user,
									id: "333333333333333333",
									displayName: "mod_one",
								},
								createdAt: "2026-11-03T16:20:00.000Z",
								decidedAt: "2026-11-03T18:00:00.000Z",
							},
						],
						total: 2,
						counts: { accepted: 0, denied: 1, pending: 1 },
						canReview: true,
					})),
				),
			);
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			const component = await mountSuspended(GuildAppealsQueue);
			await vi.waitFor(() => expect(component.text()).toContain("@alt_account"));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("DashboardMyAppeals", () => {
		const GUILD_ID = "123456789012345681";
		const guild = { id: GUILD_ID, name: "Pixel Parlor", icon: null };
		const banCase = {
			id: 212,
			type: "Ban" as const,
			reason: "Advertising",
			createdAt: "2026-11-01T12:00:00.000Z",
			duration: null,
			state: "active" as const,
		};

		it("should have no accessibility violations with an open and a pending case", async () => {
			server.use(
				http.get("/api/users/appeals", () =>
					HttpResponse.json({
						entries: [
							{
								key: "a",
								guild,
								case: banCase,
								status: "open",
								appeal: null,
								againAt: null,
								closed: null,
							},
							{
								key: "b",
								guild: { ...guild, id: "123456789012345682", name: "Game Night" },
								case: { ...banCase, id: 88, type: "Timeout", duration: 86_400_000 },
								status: "pending",
								appeal: {
									formName: "Mute or timeout",
									answers: [
										{
											questionId: "why",
											label: "Why?",
											value: "Sorry for the spam.",
										},
									],
									createdAt: "2026-11-02T12:00:00.000Z",
									decidedAt: null,
									reason: null,
								},
								againAt: null,
								closed: null,
							},
						],
						openCount: 1,
					}),
				),
			);
			const component = await mountSuspended(DashboardMyAppeals);
			await vi.waitFor(() => expect(component.findAll("article")).toHaveLength(2));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
			component.unmount();
		});

		it("should have no accessibility violations with the appeal dialog open", async () => {
			const formCase = {
				id: 212,
				type: "Ban",
				reason: "Advertising",
				createdAt: 0,
				duration: null,
			};
			const questions: AppealQuestion[] = [
				{ id: "info", kind: "display", content: "Be honest." },
				{
					id: "why",
					kind: "text",
					label: "Why?",
					help: "In your own words.",
					long: true,
					maxLength: 1000,
					required: true,
				},
				{
					id: "rules",
					kind: "choice",
					label: "Did you read the rules?",
					min: 1,
					max: 1,
					options: [
						{ label: "Yes", value: "yes" },
						{ label: "Not yet", value: "no" },
					],
					required: true,
				},
				{
					id: "where",
					kind: "choice",
					label: "Where did it happen?",
					min: 1,
					max: 2,
					options: [
						{ label: "Chat", value: "chat" },
						{ label: "Voice", value: "voice" },
					],
					required: false,
				},
				{
					id: "shots",
					kind: "attachment",
					label: "Screenshots",
					imagesOnly: true,
					min: 0,
					max: 3,
				},
			];
			const form = {
				id: "ban",
				name: "Ban appeal",
				description: "Tell the staff what happened.",
				icon: "🔨",
				questions,
				lockReason: null,
				lock: null,
				until: null,
				cases: [formCase],
			};
			const page: AppealPage = {
				guild,
				enabled: true,
				block: null,
				forms: [
					form,
					{
						...form,
						id: "promo",
						name: "Ad or self-promo",
						lock: "cooldown",
						lockReason: "Opens again on Monday.",
						cases: [],
					},
				],
				appeals: [],
			};
			const component = await mountSuspended(DashboardMyAppealDialog, {
				props: {
					open: true,
					entry: {
						key: "a",
						guild,
						case: banCase,
						status: "open",
						appeal: null,
						againAt: null,
						closed: null,
					},
					loadPage: () => Promise.resolve({ ok: true, value: page }),
					submit: () => Promise.resolve({ ok: true, value: undefined }),
				},
				attachTo: document.body,
			});
			await vi.waitFor(() =>
				expect(document.querySelector('[role="dialog"] form')).not.toBeNull(),
			);
			const panel = document.querySelector('[role="dialog"]');
			const results = await runAxe(component, { include: panel ? [panel] : [] });
			expect(results.violations).toEqual([]);
			component.unmount();
		});
	});

	describe("GuildAppealsEmojiPicker", () => {
		it("should have no accessibility violations with the picker open", async () => {
			const component = await mountSuspended(GuildAppealsEmojiPicker, {
				props: {
					modelValue: "😀",
					servers: [{ id: "123456789012345678", name: "wolf", animated: false }],
				},
				attachTo: document.body,
			});
			await component.get('button[aria-haspopup="dialog"]').trigger("click");
			await vi.waitFor(
				() =>
					expect(
						document.querySelector('[data-cell][aria-label="grinning face"]'),
					).not.toBeNull(),
				{ timeout: 20_000 },
			);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
			component.unmount();
		});
	});

	describe("GuildAppealsFormEditor", () => {
		it("should have no accessibility violations with the editor open", async () => {
			const GUILD_ID = "123456789012345678";
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
			const component = await mountSuspended(GuildAppealsFormEditor, {
				props: {
					open: true,
					guild: createMockOauthFlattenedGuild({ id: GUILD_ID }),
					form: {
						id: "1",
						guildId: GUILD_ID,
						name: "Ban appeal",
						description: "For bans only.",
						icon: "🔨",
						enabled: false,
						lockReason: "Closed for the week.",
						types: [0],
						requiredRoles: [],
						restrictedRoles: [],
						questions: [
							{
								id: "why",
								kind: "text",
								label: "Why?",
								placeholder: "Be honest",
								long: true,
								maxLength: 1000,
								required: true,
							},
							{
								id: "which",
								kind: "choice",
								label: "Which rule?",
								options: [
									{ label: "Spam", value: "a" },
									{ label: "Insults", value: "b" },
								],
								min: 1,
								max: 1,
								required: true,
							},
						],
						position: 0,
					},
				},
				attachTo: document.body,
			});
			await vi.waitFor(() =>
				expect(document.querySelector('[role="dialog"] form')).not.toBeNull(),
			);
			const panel = document.querySelector('[role="dialog"]');
			const results = await runAxe(component, { include: panel ? [panel] : [] });
			expect(results.violations).toEqual([]);
			component.unmount();
		});
	});

	describe("automatic channel sections", () => {
		const GUILD_ID = "123456789012345678";
		const CHANNEL = "234567890123456789";

		function prepare() {
			useActiveGuild().selectGuild(GUILD_ID);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
		}

		it("should have no accessibility violations on Auto-Delete", async () => {
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/autodelete`, () =>
					HttpResponse.json([
						{ allow: ["links"], bots: true, channelId: CHANNEL, delay: 60, id: "1" },
					]),
				),
			);
			prepare();
			const component = await mountSuspended(GuildSettingsAutoDelete);
			await vi.waitFor(() => expect(component.find("tbody tr").exists()).toBe(true));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("should have no accessibility violations on Auto-Purge", async () => {
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/autopurge`, () =>
					HttpResponse.json([
						{
							channelId: CHANNEL,
							filter: "contains",
							id: "1",
							interval: 86_400,
							nextRunAt: "2026-10-23T04:00:00.000Z",
							value: "discord.gg/",
						},
					]),
				),
			);
			prepare();
			const component = await mountSuspended(GuildSettingsAutoPurge);
			await vi.waitFor(() => expect(component.find("tbody tr").exists()).toBe(true));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("should have no accessibility violations on Auto-Message", async () => {
			server.use(
				http.get(`/api/guilds/${GUILD_ID}/automessage`, () =>
					HttpResponse.json([
						{
							channelId: CHANNEL,
							content: "Read the rules before posting.",
							id: "1",
							interval: 86_400,
							mentions: false,
							nextRunAt: "2026-10-23T09:00:00.000Z",
						},
					]),
				),
			);
			prepare();
			const component = await mountSuspended(GuildSettingsAutoMessage);
			await vi.waitFor(() => expect(component.find("li").exists()).toBe(true));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("the Social module", () => {
		const CHANNEL = "234567890123456789";

		// Each state has a server of its own: the answer of one is kept under its ID.
		function socialState(guildId: string, state: Record<string, unknown>) {
			server.use(
				http.get(`/api/guilds/${guildId}/social`, () =>
					HttpResponse.json({
						enabled: true,
						installed: true,
						limits: {
							messageLength: 200,
							subscriptions: 25,
							targetLength: 500,
							xAccounts: 2,
						},
						providers: [{ configured: true, manageable: true, name: "Rss" }],
						subscriptions: [],
						twitch: [],
						...state,
					}),
				),
			);
			useActiveGuild().selectGuild(guildId);
			useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: guildId }));
		}

		it("should have no accessibility violations on its subscriptions", async () => {
			socialState("123456789012345671", {
				subscriptions: [
					{
						channelId: CHANNEL,
						createdAt: "2026-11-01T10:00:00.000Z",
						deliveryError: "MissingPermissions",
						displayName: "Example feed",
						filters: [],
						health: "active",
						lastCheckedAt: null,
						manageable: true,
						message: "New post",
						provider: "Rss",
						sourceId: "5",
						target: "https://example.com/feed.xml",
					},
				],
				twitch: [
					{
						channelId: CHANNEL,
						message: null,
						revoked: false,
						streamerId: "123",
						streamerName: "CoolStreamer",
						type: "StreamOnline",
					},
				],
			});
			const component = await mountSuspended(GuildSettingsSocial);
			await vi.waitFor(() => expect(component.findAll("tbody tr")).toHaveLength(2));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("should have no accessibility violations with no subscription", async () => {
			socialState("123456789012345672", {});
			const component = await mountSuspended(GuildSettingsSocial);
			await vi.waitFor(() => expect(component.text()).toContain("No subscription yet"));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("should have no accessibility violations where Staryl is not in the server", async () => {
			socialState("123456789012345673", { installed: false });
			const component = await mountSuspended(GuildSettingsSocial);
			await vi.waitFor(() =>
				expect(component.text()).toContain("Staryl is not in this server"),
			);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("should have no accessibility violations in the add dialog", async () => {
			socialState("123456789012345674", {});
			const component = await mountSuspended(GuildSettingsSocial, {
				attachTo: document.body,
			});
			await vi.waitFor(() => expect(component.text()).toContain("No subscription yet"));
			const add = component
				.findAll("button")
				.find((button) => button.text() === "Add subscription");
			await add?.trigger("click");
			await vi.waitFor(() =>
				expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
			);
			const panel = document.querySelector('[role="dialog"]');
			const results = await runAxe(component, { include: panel ? [panel] : [] });
			expect(results.violations).toEqual([]);
			component.unmount();
		});

		it("should have no accessibility violations in the edit dialog", async () => {
			socialState("123456789012345675", {
				subscriptions: [
					{
						channelId: CHANNEL,
						createdAt: "2026-11-01T10:00:00.000Z",
						deliveryError: null,
						displayName: "Example feed",
						filters: [],
						health: "active",
						lastCheckedAt: null,
						manageable: true,
						message: "New post",
						provider: "Rss",
						sourceId: "5",
						target: "https://example.com/feed.xml",
					},
				],
			});
			const component = await mountSuspended(GuildSettingsSocial, {
				attachTo: document.body,
			});
			await vi.waitFor(() => expect(component.findAll("tbody tr")).toHaveLength(1));
			await component
				.get('[aria-label^="Edit the subscription to Example feed"]')
				.trigger("click");
			await vi.waitFor(() =>
				expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
			);
			const panel = document.querySelector('[role="dialog"]');
			const results = await runAxe(component, { include: panel ? [panel] : [] });
			expect(results.violations).toEqual([]);
			component.unmount();
		});

		it.each([
			["on", { enabled: true, kind: "ready", summary: "2 subscriptions" }],
			["off", { enabled: false, kind: "ready", summary: "No subscription" }],
			[
				"not in the server",
				{ inviteUrl: "https://discord.com/oauth2", kind: "not-installed" },
			],
			["not available", { kind: "unavailable" }],
		] as const)(
			"should have no accessibility violations on its module card when %s",
			async (_name, status) => {
				const component = await mountSuspended(GuildExternalModuleCard, {
					props: {
						description: "Staryl posts a notification in a channel.",
						icon: "lucide:rss",
						service: "Staryl",
						status,
						title: "Social",
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			},
		);
	});

	describe("GuildReportsQueue", () => {
		// Each test registers the queue's answer itself, so either runs alone.
		beforeEach(() => {
			server.use(
				http.get("/api/guilds/123456789012345678/reports", () =>
					HttpResponse.json({
						entries: [
							{
								action: null,
								attachments: [],
								caseId: null,
								channelId: "323456789012345678",
								closedAt: null,
								content: "Buy followers here",
								createdAt: "2026-10-14T12:32:00.000Z",
								id: "412",
								messageId: "423456789012345678",
								reason: "Spamming the same link in #general",
								status: "Open",
								targetId: "223456789012345678",
								targetTag: "loud-user",
								moderatorId: null,
								moderatorMember: null,
								reporterId: "300000000000000001",
								reporterMember: {
									deaf: false,
									flags: 0,
									joined_at: "",
									mute: false,
									roles: [],
									user: {
										avatar: null,
										discriminator: "0",
										global_name: null,
										id: "300000000000000001",
										username: "flamey",
									},
								},
							},
						],
						total: 1,
					}),
				),
			);
		});

		it("should have no accessibility violations", async () => {
			useActiveGuild().selectGuild("123456789012345678");
			useGuildData().setGuildData(
				createMockOauthFlattenedGuild({ id: "123456789012345678", name: "WolfStar HQ" }),
			);
			const component = await mountSuspended(GuildReportsQueue);
			await vi.waitFor(() => expect(component.find("tbody tr").exists()).toBe(true));
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});

		it("should have no accessibility violations with a report open in the side panel", async () => {
			useActiveGuild().selectGuild("123456789012345678");
			useGuildData().setGuildData(
				createMockOauthFlattenedGuild({ id: "123456789012345678", name: "WolfStar HQ" }),
			);
			const component = await mountSuspended(GuildReportsQueue, { attachTo: document.body });
			await vi.waitFor(() => expect(component.find("tbody tr").exists()).toBe(true));
			await component.get('tbody button[aria-haspopup="dialog"]').trigger("click");
			await vi.waitFor(() =>
				expect(document.querySelector('[role="dialog"] dl')).not.toBeNull(),
			);
			const panel = document.querySelector('[role="dialog"]');
			const results = await runAxe(component, { include: panel ? [panel] : [] });
			expect(results.violations).toEqual([]);
			component.unmount();
		});
	});

	describe("GuildAuditChanges", () => {
		it("should have no accessibility violations", async () => {
			const component = await mountSuspended(GuildAuditChanges, {
				props: {
					entry: {
						...MOCK_AUDIT_ENTRY,
						changes: {
							changed: {
								language: { from: "en-US", to: "it-IT" },
								modulesAutomod: { from: false, to: true },
							},
						},
					},
				},
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("GuildCasesDetail", () => {
		it("should have no accessibility violations", async () => {
			const component = await mountSuspended(GuildCasesDetail, {
				props: {
					detail: null,
					status: "success",
					view: "details",
					entry: {
						...MOCK_MODERATION_ENTRY,
						typeName: "Mute",
						duration: 3600,
						metadata: {
							archived: false,
							completed: true,
							temporary: true,
							undo: false,
							native: false,
						},
						status: "completed",
						extra: { kind: "roles", roleIds: ["333333333333333333"] },
						message: {
							channelId: "444444444444444444",
							messageId: "555555555555555555",
						},
					},
				},
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("the forms that change a case", () => {
		const entry = {
			...MOCK_MODERATION_ENTRY,
			typeName: "Mute" as const,
			duration: 3600,
			metadata: {
				archived: false,
				completed: false,
				temporary: true,
				undo: false,
				native: false,
			},
			status: "open" as const,
		};

		it("should have no accessibility violations in the edit form", async () => {
			const component = await mountSuspended(GuildCasesEditForm, {
				props: { detail: null, entry },
			});
			expect(component.find("textarea").exists()).toBe(true);
			expect((await runAxe(component)).violations).toEqual([]);
		});

		it("should have no accessibility violations in the archive form", async () => {
			const component = await mountSuspended(GuildCasesArchiveForm, {
				props: { caseId: entry.id },
			});
			expect((await runAxe(component)).violations).toEqual([]);
		});

		it("should have no accessibility violations in the delete confirmation", async () => {
			const component = await mountSuspended(GuildCasesDeleteConfirm, {
				props: { caseId: entry.id, caseNumber: entry.caseNumber },
			});
			expect((await runAxe(component)).violations).toEqual([]);
		});
	});

	describe("DashboardContextCard", () => {
		it("should have no accessibility violations on a module section and elsewhere", async () => {
			useActiveGuild().selectGuild("123456789012345678");
			useActiveGuild().setSection("automod");
			// The switch shows once the saved settings are in.
			useGuildSettings().setGuildSettings(createMockGuildData("123456789012345678"));
			const withSwitch = await mountSuspended(DashboardContextCard, {
				route: "/?screen=page",
			});
			expect(withSwitch.find('[role="switch"]').exists()).toBe(true);
			expect((await runAxe(withSwitch)).violations).toEqual([]);

			useActiveGuild().setSection("commands");
			const withList = await mountSuspended(DashboardContextCard, {
				route: "/?screen=page",
			});
			expect((await runAxe(withList)).violations).toEqual([]);
		});
	});

	describe("DashboardPageHeader", () => {
		it("should have no accessibility violations", async () => {
			const component = await mountSuspended(DashboardPageHeader, {
				props: { description: "Turn modules on or off.", title: "Modules" },
			});
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("IconsApp", () => {
		it("should have no accessibility violations", async () => {
			const component = await mountSuspended(IconsApp);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("IconsWolfstar", () => {
		it("should have no accessibility violations", async () => {
			const component = await mountSuspended(IconsWolfstar);
			const results = await runAxe(component);
			expect(results.violations).toEqual([]);
		});
	});

	describe("AppFooter", () => {
		it("has no axe-core violations", async () => {
			const wrapper = await mountSuspended(AppFooter);
			const results = await runAxe(wrapper);
			expect(results.violations).toEqual([]);
		});

		it("exposes the footer landmark with an accessible name", async () => {
			const wrapper = await mountSuspended(AppFooter);
			expect(wrapper.find("[aria-label='Site footer']").exists()).toBe(true);
		});

		it("marks the decorative logo as an image and hides the inner svg from AT", async () => {
			const wrapper = await mountSuspended(AppFooter);
			const logo = wrapper.find("[role='img'][aria-label='WolfStar logo']");
			expect(logo.exists()).toBe(true);
			expect(logo.find("svg").attributes("aria-hidden")).toBe("true");
		});

		it("gives the external links accessible names that announce a new tab", async () => {
			const wrapper = await mountSuspended(AppFooter);
			expect(
				wrapper.find("[aria-label='Visit WolfStar on GitHub - opens in new tab']").exists(),
			).toBe(true);
			expect(
				wrapper
					.find("[aria-label='Join the WolfStar Discord - opens in new tab']")
					.exists(),
			).toBe(true);
			expect(
				wrapper.find("[aria-label='Follow WolfStar on X - opens in new tab']").exists(),
			).toBe(true);
		});
	});

	describe("AppHeader", () => {
		it("has no axe-core violations", async () => {
			const wrapper = await mountAppHeader();
			const results = await runAxe(wrapper);
			expect(results.violations).toEqual([]);
		});

		it("renders the banner landmark", async () => {
			const wrapper = await mountAppHeader();
			expect(wrapper.find("header").exists()).toBe(true);
		});

		it("names the primary navigation for assistive tech", async () => {
			const wrapper = await mountAppHeader();
			expect(wrapper.find("[aria-label='Main navigation']").exists()).toBe(true);
		});

		it("renders the WolfStar logo mark with the resized svg hidden from AT", async () => {
			const wrapper = await mountAppHeader();
			const brandLink = wrapper.find("a[aria-label='WolfStar home']");
			expect(brandLink.exists()).toBe(true);

			const svg = brandLink.find("svg");
			expect(svg.exists()).toBe(true);
			expect(svg.attributes("aria-hidden")).toBe("true");
			expect(svg.classes()).toContain("h-20");
			expect(svg.classes()).toContain("w-45");
		});
	});

	describe("AppHeaderAuth", () => {
		it("has no axe-core violations", async () => {
			const wrapper = await mountSuspended(AppHeaderAuth);
			const results = await runAxe(wrapper);
			expect(results.violations).toEqual([]);
		});

		it("renders sign-in buttons that link to /login with an accessible name", async () => {
			const wrapper = await mountSuspended(AppHeaderAuth);
			const signInLinks = wrapper.findAll("a[href='/login']");
			expect(signInLinks.length).toBeGreaterThan(0);
			for (const link of signInLinks) {
				expect(link.attributes("aria-label")).toBe("Sign in with Discord");
			}
		});

		it("renders a settings button with an accessible name for guests", async () => {
			const wrapper = await mountSuspended(AppHeaderAuth);
			const settingsButtons = wrapper.findAll('button[aria-label="Settings"]');
			expect(settingsButtons.length).toBeGreaterThan(0);
		});
	});

	describe("AppHeaderAuthSkeleton", () => {
		it.each([false, true])("has no axe-core violations (mobile: %s)", async (mobile) => {
			const wrapper = await mountSuspended(AppHeaderAuthSkeleton, { props: { mobile } });
			const results = await runAxe(wrapper);
			expect(results.violations).toEqual([]);
		});
	});

	describe("AppPreferences", () => {
		it("has no axe-core violations", async () => {
			const wrapper = await mountSuspended(AppPreferences);
			const results = await runAxe(wrapper);
			expect(results.violations).toEqual([]);
		});

		it("has no axe-core violations in the compact set", async () => {
			const wrapper = await mountSuspended(AppPreferences, { props: { quick: true } });
			const results = await runAxe(wrapper);
			expect(results.violations).toEqual([]);
		});
	});

	describe("AppCustomThemeEditor", () => {
		it("has no axe-core violations", async () => {
			const wrapper = await mountSuspended(AppCustomThemeEditor);
			const results = await runAxe(wrapper);
			expect(results.violations).toEqual([]);
		});
	});

	describe("AppCustomThemePanel", () => {
		it("has no axe-core violations", async () => {
			useCustomThemePanel().open();
			const wrapper = await mountSuspended(AppCustomThemePanel, { attachTo: document.body });
			await vi.waitFor(() =>
				expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
			);
			const panel = document.querySelector('[role="dialog"]');
			const results = await runAxe(wrapper, { include: panel ? [panel] : [] });
			expect(results.violations).toEqual([]);
			useCustomThemePanel().discard();
			wrapper.unmount();
		});
	});

	describe("AppLogoMark", () => {
		it("has no axe-core violations", async () => {
			const wrapper = await mountSuspended(AppLogoMark);
			const results = await runAxe(wrapper);
			expect(results.violations).toEqual([]);
		});

		it("marks the decorative logo as aria-hidden so it is ignored by assistive tech", async () => {
			const wrapper = await mountSuspended(AppLogoMark);
			const svg = wrapper.find("svg");
			expect(svg.exists()).toBe(true);
			expect(svg.attributes("aria-hidden")).toBe("true");
			expect(svg.attributes("role")).toBeUndefined();
		});
	});

	describe("AppStarylLogoMark", () => {
		it("has no axe-core violations", async () => {
			const wrapper = await mountSuspended(AppStarylLogoMark);
			const results = await runAxe(wrapper);
			expect(results.violations).toEqual([]);
		});

		it("marks the decorative logo as aria-hidden so it is ignored by assistive tech", async () => {
			const wrapper = await mountSuspended(AppStarylLogoMark);
			const svg = wrapper.find("svg");
			expect(svg.exists()).toBe(true);
			expect(svg.attributes("aria-hidden")).toBe("true");
			expect(svg.attributes("role")).toBeUndefined();
		});
	});

	describe("Home page components", () => {
		describe("SectionHeader", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(SectionHeader, {
					props: {
						title: "And more than moderation.",
						description: "Every tool your moderation team needs.",
						headingId: "home-features-heading",
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("WolfstarHeroSection", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(WolfstarHeroSection, {
					props: {
						inviteUrl,
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("WolfstarProductProofSection", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(WolfstarProductProofSection);
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("DashboardSection", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(WolfstarDashboardSection);
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("CtaSection", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(WolfstarCtaSection, {
					props: { inviteUrl },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("CommandsShowcase", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(WolfstarCommandsShowcase);
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("CommandsSection", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(WolfstarCommandsSection);
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("StarylHeroSection", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(StarylHeroSection, {
					props: {
						inviteUrl:
							"https://discord.com/oauth2/authorize?client_id=1489991104672567386",
						release: { version: "1.0.0", time: Date.parse("2026-10-28T09:25:24Z") },
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("StarylProductProofSection", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(StarylProductProofSection);
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("StarylSocialNotification", () => {
			it.each(["feed", "post"] as const)(
				"should have no accessibility violations as a %s card",
				async (kind) => {
					const component = await mountSuspended(StarylSocialNotification, {
						props: { kind },
					});
					const results = await runAxe(component);
					expect(results.violations).toEqual([]);
				},
			);
		});

		describe("StarylCommandsShowcase", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(StarylCommandsShowcase);
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("StarylCommandsSection", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(StarylCommandsSection);
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("StarylSetupSection", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(StarylSetupSection, {
					props: { inviteUrl: "https://discord.com/oauth2/authorize?client_id=1" },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("StarylNotificationShowcase", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(StarylNotificationShowcase);
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("StarylCtaSection", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(StarylCtaSection, {
					props: {
						inviteUrl:
							"https://discord.com/oauth2/authorize?client_id=1489991104672567386",
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("ModerationShowcase", () => {
			it("should have no accessibility violations with all features visible", async () => {
				const component = await mountSuspended(WolfstarModerationShowcase);
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("ModerationShowcaseSection", () => {
			it("should have no accessibility violations", async () => {
				const component = await mountSuspended(WolfstarModerationShowcaseSection);
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});
	});

	describe("OAuth components", () => {
		describe("OauthStatusPanel", () => {
			it("should have no accessibility violations in the loading state", async () => {
				const component = await mountSuspended(OauthStatusPanel, {
					props: {
						tone: "info",
						title: "Signing you in",
						loading: true,
						icon: "ph:discord-logo-fill",
					},
					slots: {
						description: "Connecting to Discord...",
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});

			it("should have no accessibility violations in the success state", async () => {
				const component = await mountSuspended(OauthStatusPanel, {
					props: {
						tone: "success",
						title: "Welcome, redstar",
						icon: "heroicons:check-circle",
					},
					slots: {
						description: "Redirecting you to the dashboard...",
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("ErrorPage", () => {
			it("should have no accessibility violations for a 404 error", async () => {
				const component = await mountSuspended(ErrorPage, {
					props: {
						error: createError({
							status: 404,
							statusText: "Page not found",
							message: "Page not found: /missing-page",
						}),
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});

			it("should have no accessibility violations for a 500 error", async () => {
				const component = await mountSuspended(ErrorPage, {
					props: {
						error: createError({
							status: 500,
							statusText: "Internal Server Error",
							message: "fetch failed",
						}),
					},
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});

		describe("SectionBoundary", () => {
			const BrokenSection = defineComponent({
				setup() {
					throw new Error("render failed");
				},
			});

			it("should have no accessibility violations when its section renders", async () => {
				const component = await mountSuspended(SectionBoundary, {
					slots: { default: () => h("section", [h("h2", "Section"), h("p", "Content")]) },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});

			it("should have no accessibility violations in its notice", async () => {
				const component = await mountSuspended(SectionBoundary, {
					slots: { default: () => h(BrokenSection) },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});

			it("should have no accessibility violations in its notice inside an article", async () => {
				const component = await mountSuspended(SectionBoundary, {
					props: { contained: false },
					slots: { default: () => h(BrokenSection) },
				});
				const results = await runAxe(component);
				expect(results.violations).toEqual([]);
			});
		});
	});
});

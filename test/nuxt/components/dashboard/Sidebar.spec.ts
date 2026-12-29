import type { DiscordProfileUser } from "#shared/types/discord";
import type { DOMWrapper } from "@vue/test-utils";
import { AppPreferencesDialog, DashboardSidebar } from "#components";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import { createMockOauthFlattenedGuild } from "~~/test/mocks/discord";
import { createMockGuildData } from "~~/test/mocks/guildData";
import { mockAuth } from "../../utils/auth";

mockAuth({ name: "Wolf" });

// The Discord account behind the session, wearing a nameplate and a frame.
const discordUser = ref<DiscordProfileUser | null>({
	avatar: null,
	avatar_decoration_data: { asset: "a_frame", sku_id: "2" },
	collectibles: {
		nameplate: {
			asset: "nameplates/nameplates/twilight/",
			label: "",
			palette: "violet",
			sku_id: "1",
		},
	},
	discriminator: "0",
	global_name: "Wolf",
	id: "987654321098765432",
	name: "Wolf",
	username: "wolf",
} as DiscordProfileUser);
mockNuxtImport("useUser", () => () => ({ user: discordUser }));

const GUILD_ID = "123456789012345678";
const OTHER_GUILD_ID = "223456789012345678";

function openGuild(id: string, name: string) {
	useActiveGuild().selectGuild(id);
	useGuildData().setGuildData(createMockOauthFlattenedGuild({ id, name }));
	useGuildSettings().setGuildSettings(
		createMockGuildData(id, { modulesRoles: false, modulesAutomod: true }),
	);
}

type Wrapper = Awaited<ReturnType<typeof mountSuspended>>;

// Every mounted sidebar listens to the same storage key, so a sidebar left
// mounted by one test would write its pins back into the next one.
const mounted: Wrapper[] = [];
async function mountSidebar() {
	const wrapper = await mountSuspended(DashboardSidebar);
	mounted.push(wrapper);
	return wrapper;
}

function rowFor(wrapper: Wrapper, label: string) {
	const row = wrapper
		.findAll(".mana-app-sidebar-list > li")
		.find((candidate: DOMWrapper<Element>) =>
			candidate.find(".mana-app-sidebar-item").text().startsWith(label),
		);
	expect(row, `expected a "${label}" row`).toBeDefined();
	return row!;
}

describe("DashboardSidebar", () => {
	afterEach(() => {
		for (const wrapper of mounted.splice(0)) {
			wrapper.unmount();
		}
	});

	beforeEach(() => {
		localStorage.removeItem("wolfstar-dashboard-nav");
		clearNuxtState();
		useActiveGuild().selectGuild(GUILD_ID);
		useGuildData().setGuildData(
			createMockOauthFlattenedGuild({ id: GUILD_ID, name: "WolfStar HQ" }),
		);
		useGuildSettings().setGuildSettings(
			createMockGuildData(GUILD_ID, { modulesRoles: false, modulesAutomod: true }),
		);
	});

	it("names the server and lists every section", async () => {
		const wrapper = await mountSidebar();

		expect(wrapper.text()).toContain("WolfStar HQ");
		for (const label of ["Overview", "Modules", "Auto Moderation", "Moderation", "Logs"]) {
			expect(rowFor(wrapper, label).exists()).toBe(true);
		}
	});

	it("marks the open section as the current page", async () => {
		useActiveGuild().setSection("moderation");
		const wrapper = await mountSidebar();

		const current = wrapper.findAll('[aria-current="page"]');
		expect(current).toHaveLength(1);
		expect(current[0]!.text()).toContain("Moderation");
	});

	it("counts the enabled modules, with no mark on a module that is off", async () => {
		const wrapper = await mountSidebar();

		// Automod, Moderation, Reports, the Events, the Honeypot and the Auto-* are on; Roles is off.
		// Commands is not a module.
		expect(rowFor(wrapper, "Modules").find(".dashboard-nav-count").text()).toBe("8");
		expect(rowFor(wrapper, "Roles").find(".mana-badge").exists()).toBe(false);
		expect(rowFor(wrapper, "Roles").find(".rounded-full").exists()).toBe(false);
	});

	it("opens a section and says so, for a phone to show its page", async () => {
		const wrapper = await mountSidebar();

		await rowFor(wrapper, "Commands").find(".mana-app-sidebar-item").trigger("click");

		expect(useActiveGuild().section.value).toBe("commands");
		expect(wrapper.emitted("navigate")).toHaveLength(1);
	});

	// The settings open in a dialog over the list: a phone must stay on the list.
	it("opens no section when the account card opens the settings", async () => {
		usePreferencesDialog().isOpen.value = false;
		const wrapper = await mountSidebar();

		await wrapper.get("button.mana-user-dock-profile").trigger("click");

		expect(usePreferencesDialog().isOpen.value).toBe(true);
		expect(wrapper.emitted("navigate")).toBeUndefined();
		usePreferencesDialog().isOpen.value = false;
	});

	it("pins a section above the others and remembers it", async () => {
		const wrapper = await mountSidebar();

		await rowFor(wrapper, "Roles").find(".dashboard-nav-pin").trigger("click");

		const modulesGroup = wrapper
			.findAll(".mana-app-sidebar-list > li")
			.map((row) => row.text());
		expect(wrapper.text()).toContain("Pinned");
		expect(modulesGroup.findIndex((text) => text.startsWith("Roles"))).toBeLessThan(
			modulesGroup.findIndex((text) => text.startsWith("Auto Moderation")),
		);
		expect(rowFor(wrapper, "Roles").find(".dashboard-nav-pin").attributes("aria-pressed")).toBe(
			"true",
		);

		wrapper.unmount();
		const reopened = await mountSidebar();
		expect(
			rowFor(reopened, "Roles").find(".dashboard-nav-pin").attributes("aria-pressed"),
		).toBe("true");
	});

	it("keeps each server's pins to that server", async () => {
		const wrapper = await mountSidebar();
		await rowFor(wrapper, "Roles").find(".dashboard-nav-pin").trigger("click");

		openGuild(OTHER_GUILD_ID, "Other Den");
		await nextTick();
		expect(rowFor(wrapper, "Roles").find(".dashboard-nav-pin").attributes("aria-pressed")).toBe(
			"false",
		);
		expect(wrapper.text()).not.toContain("Pinned");

		openGuild(GUILD_ID, "WolfStar HQ");
		await nextTick();
		expect(rowFor(wrapper, "Roles").find(".dashboard-nav-pin").attributes("aria-pressed")).toBe(
			"true",
		);
	});

	it("offers only the modules opened last on this server as shortcuts", async () => {
		const wrapper = await mountSidebar();
		await rowFor(wrapper, "Honeypot").find(".mana-app-sidebar-item").trigger("click");
		await nextTick();
		await rowFor(wrapper, "Roles").find(".mana-app-sidebar-item").trigger("click");
		await nextTick();

		openGuild(OTHER_GUILD_ID, "Other Den");
		await nextTick();
		expect(wrapper.findAll(".dashboard-nav-chip")).toHaveLength(0);
	});

	it("offers the modules opened last as shortcuts", async () => {
		const wrapper = await mountSidebar();

		await rowFor(wrapper, "Honeypot").find(".mana-app-sidebar-item").trigger("click");
		await nextTick();
		await rowFor(wrapper, "Roles").find(".mana-app-sidebar-item").trigger("click");
		await nextTick();

		const chips = wrapper.findAll(".dashboard-nav-chip").map((chip) => chip.text());
		// The open section is not repeated as a shortcut.
		expect(chips).toStrictEqual(["Honeypot"]);
		// They sit right above the categories of the modules.
		const recent = wrapper.get(".dashboard-nav-recent").element;
		expect(recent.nextElementSibling?.textContent).toContain("Moderation");
		const firstGroup = wrapper.findAll(".mana-app-sidebar-group").at(0)!.element;
		expect(
			firstGroup.compareDocumentPosition(recent) & Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
	});

	it("has no filter above the list", async () => {
		const wrapper = await mountSidebar();

		expect(wrapper.find(".mana-app-sidebar-search").exists()).toBe(false);
		expect(wrapper.find('input[type="search"]').exists()).toBe(false);
	});

	it("folds a category away and leaves the others, Commands and Logs", async () => {
		const wrapper = await mountSidebar();

		const toggle = wrapper
			.findAll(".mana-app-sidebar-group-toggle")
			.find((button) => button.text().includes("Moderation"));
		await toggle!.trigger("click");

		expect(toggle!.attributes("aria-expanded")).toBe("false");
		expect(wrapper.text()).not.toContain("Auto Moderation");
		expect(rowFor(wrapper, "Roles").exists()).toBe(true);
		expect(rowFor(wrapper, "Commands").exists()).toBe(true);
		expect(rowFor(wrapper, "Logs").exists()).toBe(true);
	});

	it("sorts the modules under Moderation, Utility and Engagement, and puts Commands, Dashboard access and Logs at the top", async () => {
		const wrapper = await mountSidebar();

		// Only the categories have a title and fold; the tools are a group with none.
		const titles = wrapper
			.findAll(".mana-app-sidebar-group-toggle")
			.map((toggle) => toggle.text());
		expect(titles).toStrictEqual(["Moderation", "Utility", "Engagement"]);
		// As in Mana's AppShell, the general entries come first: Home's group, then the tools.
		const [, tools] = wrapper.findAll(".mana-app-sidebar-group");
		expect(tools?.find(".mana-app-sidebar-group-header").exists()).toBe(false);
		expect(tools?.text()).toContain("Commands");
		expect(tools?.text()).toContain("Dashboard access");
		expect(tools?.text()).toContain("Logs");

		// The events are a module, so they can be pinned.
		expect(rowFor(wrapper, "Events").find(".dashboard-nav-pin").exists()).toBe(true);

		for (const label of ["Commands", "Logs"]) {
			const row = rowFor(wrapper, label);
			expect(row.find(".dashboard-nav-pin").exists()).toBe(false);
		}
	});

	// The dialog is mounted by `app.vue`, apart from the sidebar, so both are
	// rendered here.
	it("opens the settings from the account card, with the bug report in them", async () => {
		usePreferencesDialog().isOpen.value = false;
		const wrapper = await mountSuspended(
			defineComponent({
				setup: () => () => [h(DashboardSidebar), h(AppPreferencesDialog)],
			}),
			{ attachTo: document.body },
		);
		mounted.push(wrapper);

		// `useUserSession()` cannot be mocked in browser mode, so the card is
		// found by its class and the session's name is not checked.
		const account = wrapper.get("button.mana-user-dock-profile");
		expect(account.get(".sr-only").text()).toMatch(/^User settings for/);
		await account.trigger("click");

		expect(usePreferencesDialog().isOpen.value).toBe(true);
		await vi.waitFor(() => {
			expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain(
				"Report a Bug",
			);
		});
		const report = [
			...document.body.querySelectorAll<HTMLButtonElement>(".settings-nav-item"),
		].find((item) => item.textContent?.includes("Report a Bug"));
		report!.click();
		await vi.waitFor(() => {
			expect(document.body.querySelector('[role="dialog"] textarea')).not.toBeNull();
		});

		usePreferencesDialog().isOpen.value = false;
	});

	it("filters settings by name", async () => {
		usePreferencesDialog().open();
		const wrapper = await mountSuspended(AppPreferencesDialog, { attachTo: document.body });
		mounted.push(wrapper);
		await vi.waitFor(() =>
			expect(document.body.querySelector(".settings-search input")).not.toBeNull(),
		);
		const input = document.body.querySelector<HTMLInputElement>(".settings-search input")!;
		input.value = "appearance";
		input.dispatchEvent(new Event("input", { bubbles: true }));
		await vi.waitFor(() => {
			const menu = document.body.querySelector(".settings-nav")!;
			expect(menu.textContent).toContain("Appearance");
			expect(menu.textContent).not.toContain("Accessibility");
		});
		usePreferencesDialog().isOpen.value = false;
	});

	it("says so when no setting matches the search", async () => {
		usePreferencesDialog().open();
		const wrapper = await mountSuspended(AppPreferencesDialog, { attachTo: document.body });
		mounted.push(wrapper);
		await vi.waitFor(() =>
			expect(document.body.querySelector(".settings-search input")).not.toBeNull(),
		);
		const input = document.body.querySelector<HTMLInputElement>(".settings-search input")!;
		input.value = "zzzz";
		input.dispatchEvent(new Event("input", { bubbles: true }));
		await vi.waitFor(() => {
			const empty = document.body.querySelector(".settings-empty");
			expect(empty?.getAttribute("role")).toBe("status");
			expect(document.body.querySelector(".settings-nav-item")).toBeNull();
		});
		usePreferencesDialog().isOpen.value = false;
	});

	it("keeps the nameplate palette behind the account while fading the artwork", async () => {
		const wrapper = await mountSidebar();
		const palette = wrapper.get(".account-nameplate").element as HTMLElement;
		const art = wrapper.get(".account-nameplate-art").element as HTMLElement;
		expect(palette.style.background).not.toBe("");
		expect(palette.style.maskImage).toBe("");
		expect(art.style.maskImage).not.toBe("");
	});

	it("wears the account's nameplate and avatar frame from Discord's CDN", async () => {
		const wrapper = await mountSidebar();

		const plate = wrapper.get(".account-nameplate-art");
		expect(plate.attributes("src") ?? plate.attributes("poster")).toContain(
			"/assets/collectibles/nameplates/nameplates/twilight/",
		);
		expect(wrapper.get(".user-avatar-decoration").attributes("src")).toContain(
			"/avatar-decoration-presets/a_frame.png",
		);
	});
});

import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { defineComponent, h, ref } from "vue";
import DashboardLayout from "~/layouts/dashboard.vue";
import { mockAuth } from "../utils/auth";

mockAuth({ name: "Wolf" });
mockNuxtImport("useUser", () => () => ({
	guilds: ref([]),
	status: ref("success"),
	user: ref(null),
}));

const Page = defineComponent({
	render: () => h("main", { class: "test-page" }, "page"),
});

async function mountLayout(route = "/") {
	return mountSuspended(DashboardLayout, {
		attachTo: document.body,
		route,
		slots: { default: () => h(Page) },
	});
}

function box(selector: string) {
	const element = document.querySelector<HTMLElement>(selector);
	if (!element) throw new Error(`expected ${selector}`);
	return element.getBoundingClientRect();
}

function style(selector: string) {
	const element = document.querySelector<HTMLElement>(selector);
	if (!element) throw new Error(`expected ${selector}`);
	return getComputedStyle(element);
}

describe("the dashboard's Mana AppShell", () => {
	beforeEach(() => {
		clearNuxtState();
	});

	afterEach(async () => {
		await page.viewport(1280, 900);
	});

	it("lays out a top bar, the rail on the shell, the sidebar and the page in one inset panel and a status bar", async () => {
		await page.viewport(1280, 900);
		const wrapper = await mountLayout();

		try {
			const shell = document.querySelector(".mana-app-shell");
			expect(shell?.classList.contains("console")).toBe(true);
			expect(shell?.getAttribute("data-surface-style")).toBe("inset");
			expect(
				document.querySelector(".mana-shell-nav")?.getAttribute("data-sidebar-style"),
			).toBe("surface");

			// Mana's 46px top bar and 28px status bar frame the body.
			const topBar = box(".mana-app-topbar");
			expect(topBar.top).toBe(0);
			expect(topBar.height).toBe(46);
			expect(box(".mana-app-statusbar").bottom).toBe(900);
			expect(box(".mana-app-statusbar").height).toBe(28);

			const rail = box(".mana-shell-nav-rail");
			const sidebar = box(".mana-shell-nav-sidebar");
			const surface = box(".mana-shell-surface");
			// Discord's 72px rail, the sidebar's `lg` width (14.75rem), then the page,
			// set 8px in from the shell's right edge.
			expect(rail.width).toBe(72);
			expect(sidebar.left).toBe(72);
			expect(sidebar.width).toBe(236);
			expect(surface.left).toBe(72 + 236);
			expect(surface.right).toBe(1280 - 8);
			expect(surface.top).toBe(46);
			expect(surface.bottom).toBe(900 - 28);

			// As in Discord, the panel's edge starts at the sidebar's rounded corner
			// and runs on over the page, which keeps no corner of its own there.
			const sidebarStyle = style(".mana-shell-nav-sidebar");
			expect(sidebar.top).toBe(surface.top);
			expect(sidebarStyle.borderTopWidth).toBe("1px");
			expect(sidebarStyle.borderLeftWidth).toBe("1px");
			expect(sidebarStyle.borderTopLeftRadius).not.toBe("0px");
			expect(style(".mana-shell-surface").borderTopLeftRadius).toBe("0px");
		} finally {
			wrapper.unmount();
		}
	});

	it("turns the page's panel and the sidebar into veils under a colour theme", async () => {
		await page.viewport(1280, 900);
		document.documentElement.dataset.colorTheme = "mint-apple";
		// `colorThemeVars()` sets the mix inline with the theme.
		document.documentElement.style.setProperty("--ct-mix", "0.5");
		const wrapper = await mountLayout();

		try {
			const shell = document.querySelector<HTMLElement>(".console");
			const surface = document.querySelector<HTMLElement>(".mana-shell-surface");
			const sidebar = document.querySelector<HTMLElement>(".mana-shell-nav-sidebar");
			if (!shell || !surface || !sidebar) throw new Error("expected the shell");

			const veil = (name: string) => {
				const probe = document.createElement("div");
				probe.style.backgroundColor = `var(${name})`;
				shell.append(probe);
				const color = getComputedStyle(probe).backgroundColor;
				probe.remove();
				return color;
			};
			expect(getComputedStyle(surface).backgroundColor).toBe(veil("--console-main"));
			expect(getComputedStyle(sidebar).backgroundColor).toBe(veil("--console-surface"));
			expect(getComputedStyle(sidebar).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
		} finally {
			wrapper.unmount();
			delete document.documentElement.dataset.colorTheme;
			document.documentElement.style.removeProperty("--ct-mix");
		}
	});

	it("keeps the page's own <main> the only one", async () => {
		const wrapper = await mountLayout();
		expect(document.querySelectorAll("main")).toHaveLength(1);
		expect(document.querySelector(".mana-shell-content")?.tagName).toBe("DIV");
		wrapper.unmount();
	});

	it("gives a phone's list the whole screen, with no panel edge", async () => {
		await page.viewport(390, 844);
		const wrapper = await mountLayout();

		expect(box(".mana-shell-nav").width).toBe(390);
		const sidebar = document.querySelector<HTMLElement>(".mana-shell-nav-sidebar");
		expect(sidebar && getComputedStyle(sidebar).borderLeftWidth).toBe("0px");
		const wrap = document.querySelector<HTMLElement>(".mana-shell-surface-wrap");
		expect(wrap && getComputedStyle(wrap).display).toBe("none");
		wrapper.unmount();
	});

	it("gives a phone's page the whole screen", async () => {
		await page.viewport(390, 844);
		const wrapper = await mountLayout("/?screen=page");

		const nav = document.querySelector<HTMLElement>(".mana-shell-nav");
		expect(nav && getComputedStyle(nav).display).toBe("none");
		const surface = box(".mana-shell-surface");
		expect(surface.left).toBe(0);
		expect(surface.width).toBe(390);
		wrapper.unmount();
	});
});

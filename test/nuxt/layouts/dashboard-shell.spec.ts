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

describe("the dashboard's Mana AppShell", () => {
	beforeEach(() => {
		clearNuxtState();
	});

	afterEach(async () => {
		await page.viewport(1280, 900);
	});

	it("lays out the rail, then the sidebar and the page in one panel", async () => {
		await page.viewport(1280, 900);
		const wrapper = await mountLayout();

		const shell = document.querySelector(".mana-app-shell");
		expect(shell?.classList.contains("console")).toBe(true);
		expect(shell?.getAttribute("data-surface-style")).toBe("docked");
		expect(document.querySelector(".mana-shell-nav")?.getAttribute("data-sidebar-style")).toBe(
			"surface",
		);

		const rail = box(".mana-shell-nav-rail");
		const sidebar = box(".mana-shell-nav-sidebar");
		const surface = box(".mana-shell-surface");
		// Discord's 72px rail, the sidebar's `lg` width (14.75rem), then the page.
		expect(rail.width).toBe(72);
		expect(sidebar.left).toBe(72);
		expect(sidebar.width).toBe(236);
		expect(surface.left).toBe(72 + 236);
		expect(surface.right).toBe(1280);
		expect(surface.height).toBe(900);
		wrapper.unmount();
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

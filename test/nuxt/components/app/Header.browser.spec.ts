import type { VueWrapper } from "@vue/test-utils";
import { AppHeader } from "#components";
import { mockComponent, mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

// Stub the auth dropdown so the header test doesn't trigger a real session fetch.
// The stub keeps an accessible name so it doesn't introduce axe violations.
mockComponent("AppHeaderAuth", async () => {
	const { h } = await import("vue");
	return {
		render: () =>
			h("button", { "type": "button", "aria-label": "Sign in with Discord" }, "Sign in"),
	};
});

async function openDesktopMenu(wrapper: VueWrapper, label: string) {
	const trigger = wrapper.findAll("button").find((button) => button.text().includes(label));
	expect(trigger, `no "${label}" trigger`).toBeDefined();
	await trigger!.trigger("click");
	await new Promise((resolve) => setTimeout(resolve, 100));
	await wrapper.vm.$nextTick();
}

// Accessibility audits for AppHeader live in test/nuxt/a11y.spec.ts.
describe("AppHeader", () => {
	describe("desktop menus", () => {
		it("gives every Features entry an icon badge and a description", async () => {
			const wrapper = await mountSuspended(AppHeader);
			await openDesktopMenu(wrapper, "Features");

			const rows = wrapper.findAll(".app-navbar-row");
			expect(rows).toHaveLength(3);
			expect(rows[0]!.find(".app-navbar-row-icon").exists()).toBe(true);
			expect(rows[0]!.find(".app-navbar-row-description").text()).toBe(
				"Tools to help you moderate your server",
			);
			expect(rows.map((row) => row.attributes("href"))).toStrictEqual([
				"/wolfstar#moderation-tools",
				"/wolfstar#advanced-logging",
				"/wolfstar#moderation-logs",
			]);
		});

		it("gives every Applications entry its app logo and tagline", async () => {
			const wrapper = await mountSuspended(AppHeader);
			await openDesktopMenu(wrapper, "Applications");

			const rows = wrapper.findAll(".app-navbar-row");
			expect(rows).toHaveLength(2);
			expect(rows.map((row) => row.attributes("href"))).toStrictEqual(["/", "/staryl"]);
			expect(rows[0]!.find("img").exists()).toBe(true);
			expect(rows[1]!.find(".app-navbar-row-description").text()).toBe(
				"Social updates for Discord",
			);
		});

		it("keeps the Features panel inside the dropdown", async () => {
			const { innerWidth, innerHeight } = window;
			await page.viewport(1280, 900);
			const wrapper = await mountSuspended(AppHeader, { attachTo: document.body });

			try {
				await openDesktopMenu(wrapper, "Features");

				const viewport = wrapper.get<HTMLElement>(".app-navbar-viewport").element;
				const panel = wrapper.get<HTMLElement>(".app-navbar-panel").element;
				// Layout widths exclude the scale from the opening animation.
				await expect.poll(() => panel.offsetWidth).toBeGreaterThan(0);
				await expect
					.poll(() => viewport.offsetWidth)
					.toBeGreaterThanOrEqual(panel.offsetWidth);
			} finally {
				wrapper.unmount();
				await page.viewport(innerWidth, innerHeight);
			}
		});

		it("dismisses the panel when an entry is selected", async () => {
			const wrapper = await mountSuspended(AppHeader);
			await openDesktopMenu(wrapper, "Features");
			expect(wrapper.findAll(".app-navbar-row").length).toBeGreaterThan(0);

			await wrapper.find(".app-navbar-row").trigger("click");
			await new Promise((resolve) => setTimeout(resolve, 100));
			await wrapper.vm.$nextTick();

			expect(wrapper.findAll(".app-navbar-row")).toHaveLength(0);
		});
	});

	describe("bar", () => {
		it("draws the redesign's solid 5rem bar, not UHeader's translucent one", async () => {
			const wrapper = await mountSuspended(AppHeader, { attachTo: document.body });
			const bar = getComputedStyle(wrapper.find(".app-navbar").element);

			expect(bar.getPropertyValue("--ui-header-height").trim()).toBe("5rem");
			expect(bar.backdropFilter).toBe("none");

			wrapper.unmount();
		});
	});

	describe("phone menu", () => {
		it("opens on the page's surface with the navbar's height", async () => {
			const wrapper = await mountSuspended(AppHeader, { attachTo: document.body });
			const toggle = wrapper.find("button[data-slot='toggle']");
			expect(toggle.exists()).toBe(true);
			await toggle.trigger("click");
			await new Promise((resolve) => setTimeout(resolve, 100));

			// Teleported to the body: neither `.app-navbar`'s rules nor its height reach it.
			const dialog = document.querySelector<HTMLElement>("[role='dialog']");
			expect(dialog).not.toBeNull();
			expect(dialog!.classList).toContain("bg-base-100");
			expect(dialog!.classList).not.toContain("bg-(--popover-surface)");
			expect(dialog!.querySelector("[data-slot='header']")?.classList).toContain("h-20");

			wrapper.unmount();
		});

		// Without a size the app logos are drawn as large as their files.
		it("keeps the app logos of its Applications rows at the size of an icon", async () => {
			const wrapper = await mountSuspended(AppHeader, { attachTo: document.body });
			await wrapper.find("button[data-slot='toggle']").trigger("click");
			await new Promise((resolve) => setTimeout(resolve, 100));

			const dialog = document.querySelector<HTMLElement>("[role='dialog']");
			const group = [...(dialog?.querySelectorAll("button") ?? [])].find((button) =>
				button.textContent?.includes("Applications"),
			);
			if (group?.getAttribute("aria-expanded") !== "true") group?.click();
			await new Promise((resolve) => setTimeout(resolve, 300));

			const logos = [
				...(dialog?.querySelectorAll<HTMLElement>("[data-slot='linkLeadingAvatar']") ?? []),
			];
			expect(logos).toHaveLength(2);
			for (const logo of logos) {
				expect(logo.getBoundingClientRect().width).toBe(24);
			}

			wrapper.unmount();
		});
	});

	describe("hydration safety", () => {
		it("renders deterministically across mounts (no SSR/client divergence)", async () => {
			const first = await mountSuspended(AppHeader);
			const second = await mountSuspended(AppHeader);
			expect(second.html()).toBe(first.html());
		});
	});
});

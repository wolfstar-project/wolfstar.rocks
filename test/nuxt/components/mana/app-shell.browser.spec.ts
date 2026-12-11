import { ManaAppShell } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import { h, nextTick } from "vue";
import "~/assets/css/mana.css";

describe("ManaAppShell", () => {
	it("draws Mana's regions for the slots it is given, and only those", async () => {
		const shell = await mountSuspended(ManaAppShell, {
			slots: {
				rail: () => h("nav", "rail"),
				sidebar: () => h("div", "sidebar"),
				header: () => h("header", "header"),
				default: () => h("p", "content"),
			},
		});
		expect(shell.get(".mana-shell-nav").attributes("data-has-rail")).toBe("true");
		expect(shell.get(".mana-shell-nav-rail").text()).toBe("rail");
		expect(shell.get(".mana-shell-nav-sidebar").text()).toBe("sidebar");
		expect(shell.get(".mana-shell-primary > header").text()).toBe("header");
		expect(shell.get("main.mana-shell-content").text()).toBe("content");
		expect(shell.find(".mana-shell-aside").exists()).toBe(false);
		expect(shell.find(".mana-shell-dock-slot").exists()).toBe(false);
		expect(shell.find('[role="separator"]').exists()).toBe(false);
		expect(shell.attributes("data-surface-style")).toBe("inset");
	});

	it("puts a title bar in place of the top bar", async () => {
		const shell = await mountSuspended(ManaAppShell, {
			props: { titleBar: { title: "WolfStar" } },
			slots: { topBar: () => h("div", { class: "top" }, "top") },
		});
		expect(shell.get(".mana-shell-titlebar-center").text()).toBe("WolfStar");
		expect(shell.find(".top").exists()).toBe(false);
	});

	it("resizes the sidebar with the arrow keys, within its bounds", async () => {
		const shell = await mountSuspended(ManaAppShell, {
			props: {
				resizableSidebar: true,
				defaultSidebarWidth: 220,
				minSidebarWidth: 200,
				maxSidebarWidth: 240,
			},
			slots: { sidebar: () => h("div", "sidebar") },
		});
		const handle = shell.get('[role="separator"]');
		expect(handle.attributes("tabindex")).toBe("0");
		expect(handle.attributes("aria-label")).toBe("Resize the sidebar");
		expect(handle.attributes("aria-valuenow")).toBe("220");

		await handle.trigger("keydown", { key: "ArrowRight" });
		expect(handle.attributes("aria-valuenow")).toBe("236");
		await handle.trigger("keydown", { key: "ArrowRight" });
		expect(handle.attributes("aria-valuenow")).toBe("240");
		expect(shell.attributes("style")).toContain("--mana-sidebar-width: 240px");

		await handle.trigger("keydown", { key: "ArrowLeft" });
		await handle.trigger("keydown", { key: "ArrowLeft" });
		await handle.trigger("keydown", { key: "ArrowLeft" });
		expect(handle.attributes("aria-valuenow")).toBe("200");
	});

	it("reads the sidebar's own width, not the dock's, before it is resized", async () => {
		const shell = await mountSuspended(ManaAppShell, {
			attachTo: document.body,
			attrs: { style: "--mana-sidebar-width: 250px" },
			props: { resizableSidebar: true, maxSidebarWidth: 300 },
			slots: {
				sidebar: () => h("div", "sidebar"),
				dock: () => h("div", { style: "width: 120px" }, "dock"),
			},
		});
		const handle = shell.get('[role="separator"]');
		const sidebar = shell.get<HTMLElement>(".mana-shell-nav-sidebar").element;
		const width = Math.round(sidebar.getBoundingClientRect().width);
		expect(width).toBe(250);
		await expect.poll(() => handle.attributes("aria-valuenow")).toBe("250");

		await handle.trigger("keydown", { key: "ArrowRight" });
		expect(handle.attributes("aria-valuenow")).toBe("266");
		shell.unmount();
	});

	it("stops resizing when the browser cancels the drag", async () => {
		const shell = await mountSuspended(ManaAppShell, {
			props: { resizableSidebar: true, defaultSidebarWidth: 220 },
			slots: { sidebar: () => h("div", "sidebar") },
		});
		const handle = shell.get('[role="separator"]');
		handle.element.dispatchEvent(
			new PointerEvent("pointerdown", { bubbles: true, clientX: 100 }),
		);
		window.dispatchEvent(new PointerEvent("pointermove", { clientX: 120 }));
		await nextTick();
		expect(handle.attributes("aria-valuenow")).toBe("240");

		window.dispatchEvent(new PointerEvent("pointercancel"));
		window.dispatchEvent(new PointerEvent("pointermove", { clientX: 160 }));
		await nextTick();
		expect(handle.attributes("aria-valuenow")).toBe("240");
		expect(shell.attributes("data-dragging")).toBeUndefined();
	});

	it("leaves the sidebar's width to its CSS until it is resized", async () => {
		const shell = await mountSuspended(ManaAppShell, {
			slots: { sidebar: () => h("div", "sidebar") },
		});
		expect(shell.attributes("style") ?? "").not.toContain("--mana-sidebar-width");
	});

	it("renders the aside only while open", async () => {
		const shell = await mountSuspended(ManaAppShell, {
			props: { asideOpen: false },
			slots: { aside: () => h("div", "inspector") },
		});
		expect(shell.find(".mana-shell-aside").exists()).toBe(false);
		await shell.setProps({ asideOpen: true });
		expect(shell.get(".mana-shell-aside").text()).toBe("inspector");
	});
});

import { AppPreferencesDialog } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";

const screens = () => [
	...document.body.querySelectorAll<HTMLElement>(
		'[data-mana-component="navigation-stack"] > [data-mana-component="navigator-screen"]',
	),
];
const topScreen = () => screens().find((screen) => screen.dataset.layer === "top");

describe("AppPreferencesDialog on a phone", () => {
	afterEach(async () => {
		usePreferencesDialog().isOpen.value = false;
		await page.viewport(1280, 800);
	});

	it("pushes a page over the list with Mana's stack, and goes back to it", async () => {
		await page.viewport(390, 844);
		usePreferencesDialog().open();
		const wrapper = await mountSuspended(AppPreferencesDialog, { attachTo: document.body });

		await vi.waitFor(() => expect(topScreen()?.querySelector(".settings-nav")).toBeTruthy());
		// The list's header closes the dialog.
		const close = topScreen()!.querySelector<HTMLButtonElement>(".mana-nav-header-action")!;
		expect(close.getAttribute("aria-label")).toBe("Close");

		const appearance = [
			...topScreen()!.querySelectorAll<HTMLButtonElement>(".settings-nav-item"),
		].find((item) => item.textContent?.includes("Appearance"))!;
		// A pointer press, without focus: Safari does not focus a button on click.
		appearance.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
		appearance.click();

		await vi.waitFor(() => {
			expect(screens()).toHaveLength(2);
			expect(topScreen()?.querySelector("h2")?.textContent).toContain("Appearance");
		});
		// The list stays under the page, out of reach, and focus is on the page.
		const list = screens().find((screen) => screen.dataset.layer === "under")!;
		expect(list.inert).toBe(true);
		expect(list.getAttribute("aria-hidden")).toBe("true");
		await vi.waitFor(() => expect(topScreen()!.contains(document.activeElement)).toBe(true));

		const pageScreen = topScreen()!;
		pageScreen.querySelector<HTMLButtonElement>(".mana-nav-header-action")!.click();
		// The page leaves on its own DOM, not on a second copy of it.
		await vi.waitFor(() => expect(pageScreen.dataset.layer).toBe("exiting"));
		expect(pageScreen.isConnected).toBe(true);
		await vi.waitFor(() => {
			expect(screens()).toHaveLength(1);
			expect(document.activeElement).toBe(appearance);
		});

		close.click();
		await vi.waitFor(() => expect(usePreferencesDialog().isOpen.value).toBe(false));
		wrapper.unmount();
	});

	it("opens straight on a page asked for, with the list under it", async () => {
		await page.viewport(390, 844);
		usePreferencesDialog().open("language");
		const wrapper = await mountSuspended(AppPreferencesDialog, { attachTo: document.body });

		await vi.waitFor(() => {
			expect(screens()).toHaveLength(2);
			expect(topScreen()?.querySelector("h2")?.textContent).toContain("Language");
		});
		wrapper.unmount();
	});

	it("keeps the two panes side by side on a wide screen", async () => {
		await page.viewport(1280, 800);
		usePreferencesDialog().open();
		const wrapper = await mountSuspended(AppPreferencesDialog, { attachTo: document.body });

		await vi.waitFor(() => expect(document.body.querySelector(".settings-page")).toBeTruthy());
		expect(document.body.querySelector('[data-mana-component="navigation-stack"]')).toBeNull();
		wrapper.unmount();
	});
});

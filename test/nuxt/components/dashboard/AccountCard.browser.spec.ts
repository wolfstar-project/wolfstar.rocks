import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import AccountCard from "~/components/dashboard/AccountCard.vue";
// The dashboard layout loads Mana's sheet, which draws the dock.
import "~/assets/css/mana.css";

mockNuxtImport("useDiscordAccount", () => () => ({
	animate: ref(false),
	avatar: ref(undefined),
	// A frame is drawn a tenth past each side of the avatar, as on Discord.
	decoration: ref("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E"),
	discordUser: ref(null),
	name: ref("RedStar"),
	nameStyles: ref(null),
	nameplate: ref(null),
	username: ref("redstar071"),
}));

describe("DashboardAccountCard on a phone", () => {
	beforeAll(async () => {
		await page.viewport(390, 844);
	});

	afterAll(async () => {
		await page.viewport(1280, 900);
	});

	// Mana's UserDock: the avatar, its decoration included, stays inside the dock.
	it("keeps the avatar inside Mana's dock, with the name, the username and the controls", async () => {
		const wrapper = await mountSuspended(AccountCard, {
			attachTo: document.body,
			props: { floating: true },
		});

		const dock = wrapper.get(".mana-user-dock").element.getBoundingClientRect();
		for (const selector of [".user-avatar", ".user-avatar-decoration"]) {
			const box = wrapper.get(selector).element.getBoundingClientRect();
			expect(box.width).toBeGreaterThan(0);
			expect(box.top).toBeGreaterThanOrEqual(dock.top);
			expect(box.bottom).toBeLessThanOrEqual(dock.bottom);
			expect(box.left).toBeGreaterThanOrEqual(dock.left);
			expect(box.right).toBeLessThanOrEqual(dock.right);
		}
		expect(wrapper.get(".mana-user-dock").attributes("aria-label")).toBe("User area");
		// The name opens on the action, then holds the text the card shows (WCAG 2.5.3).
		expect(wrapper.get(".mana-user-dock-profile .sr-only").text()).toBe(
			"User settings for RedStar",
		);
		expect(wrapper.text()).toContain("redstar071");
		expect(wrapper.findAll(".mana-user-dock-ctrl-btn")).toHaveLength(2);

		wrapper.unmount();
	});
});

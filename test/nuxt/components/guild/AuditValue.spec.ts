import { GuildAuditValue } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";

// Accessibility audits for the activity log live in test/nuxt/a11y.spec.ts.
describe("GuildAuditValue", () => {
	it("draws channels and roles as read-only mentions between the words", async () => {
		const wrapper = await mountSuspended(GuildAuditValue, {
			props: {
				strongClass: "strong",
				parts: [
					{ _tag: "text", strong: true, text: "Moderation Logs" },
					{ _tag: "text", strong: false, text: ": " },
					{ _tag: "channel", text: "#moderator-only", name: "moderator-only" },
					{ _tag: "text", strong: false, text: " and " },
					{ _tag: "role", text: "@Mods", name: "Mods", color: "#e67e22" },
				],
			},
		});

		expect(wrapper.text()).toBe("Moderation Logs: #moderator-only and @Mods");
		expect(wrapper.find(".strong").text()).toBe("Moderation Logs");

		const channel = wrapper.get('[data-variant="channel"]');
		expect(channel.element.tagName).toBe("SPAN");
		expect(channel.text()).toBe("#moderator-only");

		const role = wrapper.get('[data-variant="role"]');
		expect(role.element.tagName).toBe("SPAN");
		expect(role.attributes("style")).toContain("--newt-mention-color: #e67e22");
		expect(wrapper.find("button").exists()).toBe(false);
	});

	it("keeps the theme's tint for a role with no colour", async () => {
		const wrapper = await mountSuspended(GuildAuditValue, {
			props: { parts: [{ _tag: "role", text: "@Staff", name: "Staff", color: null }] },
		});

		expect(wrapper.get('[data-variant="role"]').attributes("style")).toBeUndefined();
	});
});

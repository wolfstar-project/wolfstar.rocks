import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import LogsPill from "~/components/guild/logs/Pill.vue";

describe("GuildLogsPill", () => {
	it("puts the icon before the label as an item of the pill, not inside the truncating span", async () => {
		const wrapper = await mountSuspended(LogsPill, {
			props: { tone: "warning", icon: "ic:round-timer" },
			slots: { default: "Timeout" },
		});

		const icon = wrapper.element.children.item(0);
		const label = wrapper.element.children.item(1);
		expect(icon?.classList.contains("logs-pill-icon")).toBe(true);
		expect(icon?.getAttribute("aria-hidden")).toBe("true");
		expect(label?.classList.contains("truncate")).toBe(true);
		expect(label?.textContent).toBe("Timeout");
	});

	it("renders only the label without an icon", async () => {
		const wrapper = await mountSuspended(LogsPill, { slots: { default: "Closed" } });

		expect(wrapper.element.querySelector(".logs-pill-icon")).toBeNull();
		expect(wrapper.text()).toBe("Closed");
	});
});

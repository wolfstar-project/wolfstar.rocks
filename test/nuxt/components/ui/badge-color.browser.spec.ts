import { UBadge } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import { colors } from "~/utils/constants";

// The badge theme builds `badge-${color}` at run time, so Tailwind only
// generates those classes when the stylesheet lists them itself.
describe("UBadge colours", () => {
	it.each(colors)("draws the border of a %s badge in its own colour", async (color) => {
		const wrapper = await mountSuspended(UBadge, {
			props: { color, variant: "soft" },
			slots: { default: () => "9 / 14 enabled" },
			attachTo: document.body,
		});
		const style = getComputedStyle(wrapper.element);
		expect(style.getPropertyValue("--badge-color")).not.toBe("");
		const token = document.createElement("span");
		token.style.color = `var(--color-${color})`;
		document.body.append(token);
		expect(style.borderTopColor).toBe(getComputedStyle(token).color);
		token.remove();
		wrapper.unmount();
	});
});

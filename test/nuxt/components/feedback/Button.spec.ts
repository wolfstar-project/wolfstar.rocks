import { FeedbackButton } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, describe, expect, it, vi } from "vitest";

const mounted: Array<{ unmount: () => void }> = [];

describe("FeedbackButton", () => {
	afterEach(() => {
		for (const wrapper of mounted.splice(0)) {
			wrapper.unmount();
		}
	});

	it("opens the feedback form on a click, and again after it was closed", async () => {
		const wrapper = await mountSuspended(FeedbackButton, { attachTo: document.body });
		mounted.push(wrapper);
		const dialogForm = () => document.querySelector('[role="dialog"] form');
		expect(dialogForm()).toBeNull();

		await wrapper.get("button").trigger("click");
		await vi.waitFor(() => expect(dialogForm()).not.toBeNull(), { timeout: 15_000 });

		document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }));
		await vi.waitFor(() => expect(dialogForm()).toBeNull(), { timeout: 15_000 });

		await wrapper.get("button").trigger("click");
		await vi.waitFor(() => expect(dialogForm()).not.toBeNull(), { timeout: 15_000 });
	}, 40_000);
});

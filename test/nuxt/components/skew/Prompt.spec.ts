import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it, vi } from "vitest";
import SkewPrompt from "~/components/skew/Prompt.client.vue";

const { outdated } = vi.hoisted(() => ({ outdated: { value: true } }));

mockNuxtImport("useSkewProtection", () => () => ({
	isOnline: ref(true),
	isAppOutdated: ref(outdated.value),
	serverVersion: ref("next"),
	manifest: ref({ id: "next" }),
	onCurrentChunksOutdated: () => () => undefined,
}));

describe("SkewPrompt", () => {
	it("shows the update notice when the build is outdated", async () => {
		useState("stale-build:asking", () => false).value = false;
		const wrapper = await mountSuspended(SkewPrompt);
		expect(wrapper.find(".update-notice").exists()).toBe(true);
		wrapper.unmount();
	});

	it("steps aside while the stale-build toast asks the same thing", async () => {
		useState("stale-build:asking", () => false).value = true;
		const wrapper = await mountSuspended(SkewPrompt);
		expect(wrapper.find(".update-notice").exists()).toBe(false);

		useState("stale-build:asking").value = false;
		await nextTick();
		await vi.waitFor(() => expect(wrapper.find(".update-notice").exists()).toBe(true));
		wrapper.unmount();
	});
});

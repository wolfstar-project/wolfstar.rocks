import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import { defineComponent, h, ref } from "vue";
import SectionBoundary from "~/components/SectionBoundary.vue";

const shouldThrow = ref(true);

const Fragile = defineComponent({
	setup() {
		if (shouldThrow.value) throw new Error("render failed");
		return () => h("p", { "data-testid": "content" }, "Section content");
	},
});

describe("SectionBoundary", () => {
	it("renders its slot when nothing throws", async () => {
		shouldThrow.value = false;
		const component = await mountSuspended(SectionBoundary, {
			slots: { default: () => h(Fragile) },
		});

		expect(component.find("[data-testid='content']").exists()).toBe(true);
		expect(component.find("[role='alert']").exists()).toBe(false);
	});

	it("shows the notice in place of a section that throws, then renders it again on retry", async () => {
		shouldThrow.value = true;
		const component = await mountSuspended(SectionBoundary, {
			slots: { default: () => h(Fragile) },
		});

		expect(component.find("[data-testid='content']").exists()).toBe(false);
		const retry = component.find("button");
		expect(retry.exists()).toBe(true);

		shouldThrow.value = false;
		await retry.trigger("click");

		expect(component.find("[data-testid='content']").exists()).toBe(true);
	});
});

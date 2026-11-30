import { ManaNavigationStack } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import { nextTick } from "vue";

describe("ManaNavigationStack", () => {
	it("reads each screen's title on render, so a heading follows a change of language", async () => {
		const language = ref("en");
		const wrapper = await mountSuspended({
			components: { ManaNavigationStack },
			setup: () => ({
				stack: [{ id: "list" }, { id: "language" }],
				title: (entry: { id: string }) =>
					language.value === "en" ? `${entry.id} (en)` : `${entry.id} (it)`,
			}),
			template: `<ManaNavigationStack :initial-stack="stack" :screen-title="title">
				<template #screen="{ entry }"><p>{{ entry.id }}</p></template>
			</ManaNavigationStack>`,
		});
		const top = () => wrapper.get('[data-layer="top"] h2').text();

		expect(top()).toBe("language (en)");
		language.value = "it";
		await nextTick();
		expect(top()).toBe("language (it)");
		wrapper.unmount();
	});
});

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

	it("replaces a screen at once when it does not animate", async () => {
		const wrapper = await mountSuspended(
			{
				components: { ManaNavigationStack },
				setup: () => ({ stack: [{ id: "list" }] }),
				template: `<ManaNavigationStack ref="stack" :initial-stack="stack" :animated="false">
					<template #screen="{ entry }"><p>{{ entry.id }}</p></template>
				</ManaNavigationStack>`,
			},
			{ attachTo: document.body },
		);
		const screens = () => wrapper.findAll('[data-mana-component="navigator-screen"]');
		const stack = wrapper.getComponent(ManaNavigationStack).vm;

		stack.push("language");
		await nextTick();
		expect(screens()).toHaveLength(2);
		expect(wrapper.find('[data-entering="true"]').exists()).toBe(false);

		// The screen under the top one stays put, and nothing eases between positions.
		const under = wrapper.get('[data-layer="under"]').element;
		const style = getComputedStyle(under);
		expect(style.transitionDuration).toBe("0s");
		expect(new DOMMatrixReadOnly(style.transform).m41).toBe(0);

		stack.pop();
		await nextTick();
		expect(screens()).toHaveLength(1);
		expect(wrapper.find('[data-layer="exiting"]').exists()).toBe(false);
		wrapper.unmount();
	});
});

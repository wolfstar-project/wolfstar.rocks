import { ManaButton, ManaModal } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { afterAll, beforeAll, expect, it } from "vitest";
import { page } from "vitest/browser";
// Only the dashboard layout loads Mana's stylesheet.
import "~/assets/css/mana.css";

// A small phone: the auto-moderation rule editor's footer (Back, Cancel,
// Create the rule) ran past the dialog's edge and its last button was cut.
beforeAll(() => page.viewport(360, 740));
afterAll(() => page.viewport(1280, 800));

it("keeps every footer button inside the dialog on a phone", async () => {
	const wrapper = await mountSuspended({
		components: { ManaButton, ManaModal },
		template: `
			<ManaModal :open="true" size="xl" title="Nuova regola">
				<p>Body</p>
				<template #footer>
					<div class="flex w-full items-center gap-2.5">
						<ManaButton variant="secondary" icon="ic:round-arrow-back">Indietro</ManaButton>
						<span class="grow"></span>
						<ManaButton variant="secondary">Annulla</ManaButton>
						<ManaButton variant="primary">Crea la regola</ManaButton>
					</div>
				</template>
			</ManaModal>`,
		attachTo: document.body,
	});

	const dialog = document.querySelector<HTMLElement>("[data-mana-component='modal']");
	if (!dialog) {
		throw new Error("The modal did not render");
	}
	const edge = dialog.getBoundingClientRect();
	const buttons = [
		...dialog.querySelectorAll<HTMLElement>("footer [data-mana-component='button']"),
	];
	expect(buttons).toHaveLength(3);
	for (const button of buttons) {
		const box = button.getBoundingClientRect();
		expect(box.left).toBeGreaterThanOrEqual(edge.left);
		expect(box.right).toBeLessThanOrEqual(edge.right);
		// The label is whole, not cut with an ellipsis.
		const label = button.querySelector<HTMLElement>(".mana-button-children");
		expect(label!.scrollWidth).toBeLessThanOrEqual(label!.clientWidth);
	}
	wrapper.unmount();
});

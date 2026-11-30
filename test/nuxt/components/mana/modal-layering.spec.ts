import { ManaModal, USelectMenu } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { expect, it, vi } from "vitest";
// Only the dashboard layout loads Mana's stylesheet, where the modal's
// backdrop gets its z-index.
import "~/assets/css/mana.css";

// Nuxt UI's menus open in a portal on <body>: inside a Mana modal they must
// stack above its backdrop, or they open behind the dialog.
it("opens a Nuxt UI menu above a Mana modal's backdrop", async () => {
	const wrapper = await mountSuspended({
		components: { ManaModal, USelectMenu },
		data: () => ({ value: "a" }),
		template: `<ManaModal :open="true" title="Channel"><USelectMenu v-model="value" :items="['a', 'b']" default-open /></ManaModal>`,
		attachTo: document.body,
	});
	await vi.waitFor(() =>
		expect(document.querySelector("[data-reka-popper-content-wrapper]")).not.toBeNull(),
	);
	const popper = document.querySelector<HTMLElement>("[data-reka-popper-content-wrapper]");
	const backdrop = document.querySelector<HTMLElement>(".mana-modal-backdrop");
	expect(backdrop).not.toBeNull();
	expect(Number(getComputedStyle(popper as HTMLElement).zIndex)).toBeGreaterThan(
		Number(getComputedStyle(backdrop as HTMLElement).zIndex),
	);
	wrapper.unmount();
});

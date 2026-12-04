import { ManaModal, UModal, USelectMenu, UToaster } from "#components";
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

// The role and channel picker is a Nuxt UI modal opened from inside a Mana
// one (a rule's exemptions): it opened behind the Mana modal's backdrop.
it("opens a Nuxt UI modal above the Mana modal it was opened from", async () => {
	const wrapper = await mountSuspended({
		components: { ManaModal, UModal },
		template: `<ManaModal :open="true" title="Default rule"><UModal :open="true" title="Ignored channels"><template #body>Channels</template></UModal></ManaModal>`,
		attachTo: document.body,
	});
	await vi.waitFor(() =>
		expect(document.querySelector("[data-slot='content'][role='dialog']")).not.toBeNull(),
	);
	const backdrop = document.querySelector<HTMLElement>(".mana-modal-backdrop");
	const overlay = document.querySelector<HTMLElement>("[data-slot='overlay']");
	const content = document.querySelector<HTMLElement>("[data-slot='content'][role='dialog']");
	if (!backdrop || !overlay || !content) throw new Error("A dialog did not render");
	const backdropZ = Number(getComputedStyle(backdrop).zIndex);
	for (const layer of [overlay, content]) {
		expect(Number(getComputedStyle(layer).zIndex)).toBeGreaterThanOrEqual(backdropZ);
		// Equal z-indexes paint in document order: the picker's portal comes after.
		expect(
			backdrop.compareDocumentPosition(layer) & Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
	}
	// The topmost element at the picker's centre is the picker, not the rule's dialog.
	const box = content.getBoundingClientRect();
	const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
	expect(content.contains(hit)).toBe(true);
	wrapper.unmount();
});

// Toasts raised from a dialog must show above it: the real toaster's viewport,
// with the theme's own classes, not a stand-in element.
it("stacks the toaster above the dialogs", async () => {
	const wrapper = await mountSuspended({
		components: { ManaModal, UToaster },
		template: `<div><ManaModal :open="true" title="Rule" /><UToaster /></div>`,
		attachTo: document.body,
	});
	await vi.waitFor(() => {
		expect(document.querySelector(".mana-modal-backdrop")).not.toBeNull();
		expect(document.querySelector("[data-slot='viewport']")).not.toBeNull();
	});
	const backdrop = document.querySelector<HTMLElement>(".mana-modal-backdrop");
	const viewport = document.querySelector<HTMLElement>("[data-slot='viewport']");
	expect(Number(getComputedStyle(viewport as HTMLElement).zIndex)).toBeGreaterThan(
		Number(getComputedStyle(backdrop as HTMLElement).zIndex),
	);
	wrapper.unmount();
});

// Mana frames the modal at `100vh`, which on a phone is taller than the visible
// screen while the browser's bars show, so a tall dialog ran under them. The
// test browser has no bars, so `dvh` and `vh` compute alike: the check reads
// the rule that sizes the frame.
it("sizes the modal's frame with the dynamic viewport height", () => {
	function frameHeights(rules: CSSRuleList): string[] {
		return [...rules].flatMap((rule) => {
			if (rule instanceof CSSStyleRule && rule.selectorText === ".mana-modal-outer") {
				return rule.cssText.includes("100dvh") ? ["dvh"] : [];
			}
			return "cssRules" in rule ? frameHeights(rule.cssRules as CSSRuleList) : [];
		});
	}
	const found = [...document.styleSheets].flatMap((sheet) => frameHeights(sheet.cssRules));
	expect(found.length).toBeGreaterThan(0);
});

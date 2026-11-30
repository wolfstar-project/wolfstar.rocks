import { SelectChips } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { expect, it, vi } from "vitest";
// Only the dashboard layout loads Mana's stylesheet, where the checkbox's
// hidden input gets its position.
import "~/assets/css/mana.css";

const options = Array.from({ length: 40 }, (_, index) => ({
	label: `Role ${index + 1}`,
	value: String(index + 1),
}));

// The checkbox's input is visually hidden with `position: absolute`. Anchored
// to no row, it stays where the list was before it scrolled, so ticking a row
// near the end focused an input below the dialog and the browser scrolled the
// whole dialog to it: the title and the search went off the top, and an empty
// band opened under the footer.
it("keeps the dialog in place when a row near the end of a long list is ticked", async () => {
	const wrapper = await mountSuspended(SelectChips, {
		props: { label: "Roles", options, kind: "role", modelValue: [] },
		attachTo: document.body,
	});
	await wrapper.find(".select-chips-add").trigger("click");
	await vi.waitFor(() =>
		expect(document.querySelectorAll("[role=dialog] input[type=checkbox]")).toHaveLength(40),
	);
	const dialog = document.querySelector<HTMLElement>("[role=dialog]");
	const list = dialog?.querySelector("section")?.parentElement;
	const last = dialog?.querySelector<HTMLInputElement>("label:last-of-type input[type=checkbox]");
	const row = last?.closest("label");
	if (!dialog || !list || !last || !row) throw new Error("The dialog did not render its list");

	list.scrollTop = list.scrollHeight;
	last.focus();

	const shifted = [dialog, ...dialog.querySelectorAll<HTMLElement>("*")].filter(
		(element) => element !== list && element.scrollTop > 0,
	);
	expect(shifted).toEqual([]);
	const rowBox = row.getBoundingClientRect();
	const inputBox = last.getBoundingClientRect();
	expect(inputBox.top).toBeGreaterThanOrEqual(rowBox.top - 1);
	expect(inputBox.bottom).toBeLessThanOrEqual(rowBox.bottom + 1);
	wrapper.unmount();
});

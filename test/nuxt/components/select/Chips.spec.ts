import { SelectChips } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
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

const channels = [
	{ label: "rules", value: "1" },
	{ group: "Information", label: "welcome", value: "2" },
	{ group: "Information", label: "announcements", value: "3" },
	{ group: "Logging", label: "mod-log", value: "4" },
];

async function openPicker(props: { modelValue?: string[]; options?: typeof channels } = {}) {
	const wrapper = await mountSuspended(SelectChips, {
		props: {
			"label": "Ignored channels",
			"options": channels,
			"kind": "channel" as const,
			"modelValue": [],
			"onUpdate:modelValue": (value: string[]) => wrapper.setProps({ modelValue: value }),
			...props,
		},
		attachTo: document.body,
	});
	await wrapper.find(".select-chips-add").trigger("click");
	await vi.waitFor(() =>
		expect(document.querySelectorAll("[role=dialog] input[type=checkbox]")).toHaveLength(
			props.options?.length ?? channels.length,
		),
	);
	const dialog = document.querySelector<HTMLElement>("[role=dialog]");
	const search = dialog?.querySelector<HTMLInputElement>("input[type=search]");
	if (!dialog || !search) throw new Error("The dialog did not render");
	return { wrapper, dialog, search };
}

async function type(input: HTMLInputElement, text: string) {
	input.value = text;
	input.dispatchEvent(new Event("input"));
	await nextTick();
}

function key(element: Element, name: string) {
	element.dispatchEvent(
		new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }),
	);
}

describe("the picker dialog", () => {
	it("explains the list under its title instead of repeating the label", async () => {
		const { wrapper, dialog } = await openPicker();
		expect(dialog.textContent).toContain("Tick each channel this applies to.");
		wrapper.unmount();
	});

	it("counts the selection in words and lists it as chips", async () => {
		const { wrapper, dialog } = await openPicker({ modelValue: ["2", "4"] });
		expect(dialog.textContent).toContain("2 selected");
		const picked = dialog.querySelector("[role=group]");
		expect(picked?.textContent).toContain("#welcome");
		expect(picked?.textContent).toContain("#mod-log");
		wrapper.unmount();
	});

	it("finds a channel by its category and ignores a leading #", async () => {
		const { wrapper, dialog, search } = await openPicker();
		await type(search, "#logging");
		const rows = Array.from(dialog.querySelectorAll("[data-mana-component=checkbox]"), (row) =>
			row.textContent?.trim(),
		);
		expect(rows).toEqual(["mod-log"]);
		wrapper.unmount();
	});

	it("says what found nothing and offers to clear the search", async () => {
		const { wrapper, dialog, search } = await openPicker();
		await type(search, "zzz");
		expect(dialog.querySelector("[role=status]")?.textContent).toContain(
			"No channel matches “zzz”.",
		);
		const clear = [...dialog.querySelectorAll("button")].find(
			(button) => button.textContent?.trim() === "Clear search",
		);
		clear?.click();
		await nextTick();
		expect(search.value).toBe("");
		expect(dialog.querySelectorAll("input[type=checkbox]")).toHaveLength(4);
		wrapper.unmount();
	});

	it("ticks the first match on Enter", async () => {
		const { wrapper, search } = await openPicker();
		await type(search, "announce");
		key(search, "Enter");
		await nextTick();
		expect(wrapper.props("modelValue")).toEqual(["3"]);
		wrapper.unmount();
	});

	it("folds a category and shows it again while searching", async () => {
		const { wrapper, dialog, search } = await openPicker();
		const heading = dialog.querySelector<HTMLButtonElement>("button[aria-expanded]");
		expect(heading?.textContent).toContain("Information");
		heading?.click();
		await nextTick();
		expect(heading?.getAttribute("aria-expanded")).toBe("false");
		const rows = document.getElementById(heading?.getAttribute("aria-controls") ?? "");
		expect(rows?.style.display).toBe("none");
		await type(search, "wel");
		expect(dialog.querySelector("button[aria-expanded]")?.getAttribute("aria-expanded")).toBe(
			"true",
		);
		wrapper.unmount();
	});

	it("moves between the search, the rows and the headings with the arrow keys", async () => {
		const { wrapper, dialog, search } = await openPicker();
		search.focus();
		key(search, "ArrowDown");
		const boxes = [...dialog.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
		expect(document.activeElement).toBe(boxes[0]);
		key(boxes[0]!, "ArrowDown");
		expect(document.activeElement?.closest("button[aria-expanded]")).not.toBeNull();
		key(document.activeElement!, "ArrowDown");
		expect(document.activeElement).toBe(boxes[1]);
		key(boxes[1]!, "End");
		expect(document.activeElement).toBe(boxes.at(-1));
		key(document.activeElement!, "Home");
		key(document.activeElement!, "ArrowUp");
		expect(document.activeElement).toBe(search);
		wrapper.unmount();
	});
});

it("reaches the first heading from the search when every category is folded", async () => {
	const { wrapper, dialog, search } = await openPicker({
		options: channels.filter((option) => option.group),
	});
	for (const heading of dialog.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")) {
		heading.click();
	}
	await nextTick();
	search.focus();
	key(search, "ArrowDown");
	expect(document.activeElement).toBe(dialog.querySelector("button[aria-expanded]"));
	wrapper.unmount();
});

it("never unticks the first match on Enter, nor acts while an input method composes", async () => {
	const { wrapper, search } = await openPicker({ modelValue: ["3"] });
	await type(search, "announce");
	key(search, "Enter");
	await nextTick();
	expect(wrapper.props("modelValue")).toEqual(["3"]);
	await type(search, "welcome");
	search.dispatchEvent(
		new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true }),
	);
	await nextTick();
	expect(wrapper.props("modelValue")).toEqual(["3"]);
	wrapper.unmount();
});

it("keeps the focus among the chosen chips when one is removed", async () => {
	const { wrapper, dialog, search } = await openPicker({ modelValue: ["2", "4"] });
	const chips = () => [
		...(dialog.querySelector("[role=group]")?.querySelectorAll("button") ?? []),
	];
	chips()[0]?.click();
	await vi.waitFor(() => expect(chips()).toHaveLength(1));
	await vi.waitFor(() => expect(document.activeElement).toBe(chips()[0]));
	chips()[0]?.click();
	await vi.waitFor(() => expect(document.activeElement).toBe(search));
	wrapper.unmount();
});

it("does not tick the last search's first match on Enter while the next search is under way", async () => {
	const { wrapper, search } = await openPicker({
		kind: "member",
		remote: true,
		loading: true,
		options: [{ label: "Stella", value: "1" }],
	} as never);
	await type(search, "ste");
	key(search, "Enter");
	await nextTick();
	expect(wrapper.props("modelValue")).toEqual([]);
	await wrapper.setProps({ loading: false });
	key(search, "Enter");
	await nextTick();
	expect(wrapper.props("modelValue")).toEqual(["1"]);
	wrapper.unmount();
});

it("says a search is under way while the last one's matches are still listed", async () => {
	const { wrapper, dialog, search } = await openPicker({
		kind: "member",
		remote: true,
		loading: true,
		options: [{ label: "Stella", value: "1" }],
	} as never);
	await type(search, "ste");
	expect(dialog.querySelectorAll("input[type=checkbox]")).toHaveLength(1);
	expect(dialog.textContent).toContain("Searching…");
	await wrapper.setProps({ loading: false });
	expect(dialog.textContent).not.toContain("Searching…");
	wrapper.unmount();
});

describe("the category switch", () => {
	const switchOf = (dialog: HTMLElement, name: string) =>
		dialog.querySelector<HTMLElement>(`[role=switch][aria-label$="${name}"]`);

	it("has no switch unless asked for", async () => {
		const { wrapper, dialog } = await openPicker();
		expect(dialog.querySelector("[role=switch]")).toBeNull();
		wrapper.unmount();
	});

	it("picks every channel of a category and keeps the others", async () => {
		const { wrapper, dialog } = await openPicker({
			categoryToggle: true,
			modelValue: ["1"],
		} as never);
		switchOf(dialog, "Information")?.click();
		await nextTick();
		expect(wrapper.props("modelValue")).toEqual(["1", "2", "3"]);
		wrapper.unmount();
	});

	it("clears a whole category when it is on, and leaves single picks free", async () => {
		const { wrapper, dialog } = await openPicker({
			categoryToggle: true,
			modelValue: ["2", "3", "4"],
		} as never);
		expect(switchOf(dialog, "Information")?.getAttribute("aria-checked")).toBe("true");
		switchOf(dialog, "Information")?.click();
		await nextTick();
		expect(wrapper.props("modelValue")).toEqual(["4"]);
		expect(switchOf(dialog, "Information")?.getAttribute("aria-checked")).toBe("false");
		wrapper.unmount();
	});

	it("keeps two categories of the same name apart", async () => {
		const { wrapper, dialog } = await openPicker({
			categoryToggle: true,
			options: [
				{ group: "Text", groupId: "a", label: "one", value: "1" },
				{ group: "Text", groupId: "b", label: "two", value: "2" },
			],
		} as never);
		const switches = dialog.querySelectorAll<HTMLElement>("[role=switch]");
		expect(switches).toHaveLength(2);
		switches[0]?.click();
		await nextTick();
		expect(wrapper.props("modelValue")).toEqual(["1"]);
		wrapper.unmount();
	});
});

it("reads a saved id by its resolved name when it is not among the options", async () => {
	const wrapper = await mountSuspended(SelectChips, {
		props: {
			label: "Lockdown channels",
			options: channels,
			resolved: [{ label: "Staff", value: "9" }],
			kind: "channel",
			modelValue: ["9"],
		},
	});
	expect(wrapper.text()).toContain("Staff");
	expect(wrapper.text()).not.toContain("Unknown channel");
	wrapper.unmount();
});

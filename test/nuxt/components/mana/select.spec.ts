import { ManaSelect } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { userEvent } from "~~/test/nuxt/interaction";

const ITEMS = [
	{ label: "All", value: null },
	{ label: "Open", value: "open" },
	{ disabled: true, label: "Archived", value: "archived" },
	{ label: "Closed", value: "closed" },
];

async function mountSelect(modelValue: string | null | undefined, placeholder?: string) {
	return mountSuspended(ManaSelect, {
		attachTo: document.body,
		props: {
			"aria-label": "Status",
			"items": ITEMS,
			modelValue,
			placeholder,
			"onUpdate:modelValue": () => {},
		},
	});
}

function options() {
	return [...document.querySelectorAll<HTMLElement>("[role='option']")];
}

async function until(check: () => boolean) {
	for (let tries = 0; tries < 50 && !check(); tries++) {
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
}

describe("ManaSelect", () => {
	it("shows the chosen option's label on a labelled combobox", async () => {
		const wrapper = await mountSelect("open");
		const trigger = wrapper.get("button[role='combobox']");
		expect(trigger.attributes("aria-label")).toBe("Status");
		expect(trigger.attributes("data-mana-component")).toBe("select-input-field");
		expect(wrapper.get(".mana-select-single-option").text()).toBe("Open");
		wrapper.unmount();
	});

	it("shows the placeholder while nothing is chosen", async () => {
		const wrapper = await mountSelect(undefined, "Pick a status");
		expect(wrapper.get(".mana-select-placeholder").text()).toBe("Pick a status");
		wrapper.unmount();
	});

	it("lists the options in Mana's list box and picks one, null included", async () => {
		const wrapper = await mountSelect("open");
		await userEvent.click(wrapper.get("button[role='combobox']").element);
		await until(() => options().length === ITEMS.length);

		expect(
			document.querySelector(".mana-select-dropdown [data-mana-component='listbox']"),
		).not.toBeNull();
		expect(options().map((option) => option.textContent?.trim())).toEqual([
			"All",
			"Open",
			"Archived",
			"Closed",
		]);
		expect(options()[1]?.getAttribute("aria-selected")).toBe("true");
		expect(options()[2]?.getAttribute("aria-disabled")).toBe("true");

		const all = options()[0];
		if (!all) throw new Error("expected the first option");
		await userEvent.click(all);
		await nextTick();
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([null]);
		wrapper.unmount();
	});

	it("opens from the keyboard and moves past a disabled option", async () => {
		const wrapper = await mountSelect("open");
		const trigger = wrapper.get("button[role='combobox']").element as HTMLElement;
		trigger.focus();
		await userEvent.keyboard("{Enter}");
		await until(() => options().length === ITEMS.length);
		await until(() => document.activeElement?.getAttribute("role") === "option");

		await userEvent.keyboard("{ArrowDown}");
		await until(() => document.activeElement?.textContent?.trim() === "Closed");
		expect(document.activeElement?.textContent?.trim()).toBe("Closed");
		await userEvent.keyboard("{Enter}");
		await nextTick();
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["closed"]);
		wrapper.unmount();
	});
});

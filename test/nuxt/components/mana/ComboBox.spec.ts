import { ManaComboBox, UForm, UFormField } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import { userEvent } from "~~/test/nuxt/interaction";

const ITEMS = [
	{ group: "Text", label: "general", value: "1" },
	{ description: "Staff only", group: "Text", label: "mod-log", value: "2" },
	{ disabled: true, group: "Voice", label: "lounge", value: "3" },
	{ group: "Voice", label: "stage", value: "4" },
];

async function mountComboBox(
	props: { modelValue: string | string[] | null } & Record<string, unknown>,
) {
	return mountSuspended(ManaComboBox, {
		attachTo: document.body,
		props: {
			"ariaLabel": "Channel",
			"items": ITEMS,
			"onUpdate:modelValue": () => {},
			...props,
		},
	});
}

function options() {
	return [...document.querySelectorAll<HTMLElement>("[role='option']")];
}

function labels() {
	return options().map(
		(option) => option.querySelector(".mana-listbox-option-label")?.textContent,
	);
}

async function until(check: () => boolean) {
	for (let tries = 0; tries < 50 && !check(); tries++) {
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
}

async function open(wrapper: Awaited<ReturnType<typeof mountComboBox>>) {
	await userEvent.click(wrapper.get(".mana-select-chevron-btn").element);
	await until(() => options().length > 0);
}

describe("ManaComboBox", () => {
	it("reads the chosen label in its labelled input", async () => {
		const wrapper = await mountComboBox({ modelValue: "2" });
		const input = wrapper.get<HTMLInputElement>("input[role='combobox']");
		expect(input.attributes("aria-label")).toBe("Channel");
		expect(input.element.value).toBe("mod-log");
		wrapper.unmount();
	});

	it("shows the placeholder while nothing is chosen", async () => {
		const wrapper = await mountComboBox({ modelValue: null, placeholder: "Pick a channel" });
		const input = wrapper.get<HTMLInputElement>("input[role='combobox']");
		expect(input.element.value).toBe("");
		expect(input.attributes("placeholder")).toBe("Pick a channel");
		wrapper.unmount();
	});

	it("lists the items under their group and picks one", async () => {
		const wrapper = await mountComboBox({ modelValue: null });
		await open(wrapper);

		const groups = Array.from(document.querySelectorAll(".mana-listbox-group-label"), (label) =>
			label.textContent?.trim(),
		);
		expect(groups).toEqual(["Text", "Voice"]);
		expect(labels()).toEqual(["general", "mod-log", "lounge", "stage"]);
		expect(options()[2]?.getAttribute("aria-disabled")).toBe("true");

		await userEvent.click(options()[3]!);
		await nextTick();
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["4"]);
		wrapper.unmount();
	});

	it("keeps a single choice when its item is picked again", async () => {
		const wrapper = await mountComboBox({ modelValue: "2" });
		await open(wrapper);

		await userEvent.click(options()[1]!);
		await nextTick();
		expect(wrapper.emitted("update:modelValue")).toBeUndefined();
		wrapper.unmount();
	});

	it("filters the list on what is typed, the description included", async () => {
		const wrapper = await mountComboBox({ modelValue: null });
		const input = wrapper.get<HTMLInputElement>("input[role='combobox']").element;
		await userEvent.click(input);
		await userEvent.type(input, "staff");
		await until(() => labels().length === 1);
		expect(labels()).toEqual(["mod-log"]);

		await userEvent.clear(input);
		await userEvent.type(input, "nothing like it");
		await until(() => options().length === 0);
		expect(document.querySelector(".mana-listbox-empty")?.textContent).toContain(
			"Nothing matches",
		);
		wrapper.unmount();
	});

	it("shows a chip for each value of a multiple choice, and removes one", async () => {
		const wrapper = await mountComboBox({
			maxChips: 1,
			modelValue: ["1", "4"],
			multiple: true,
		});
		const chips = wrapper.findAll("[data-mana-component='tag']");
		expect(chips.map((chip) => chip.text())).toEqual(["general"]);
		expect(wrapper.get(".mana-combobox-more").text()).toBe("+1");

		await wrapper.get("button[aria-label='Remove general']").trigger("click");
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([["4"]]);
		wrapper.unmount();
	});

	it("clears its value with the clear button", async () => {
		const wrapper = await mountComboBox({ clearable: true, modelValue: "1" });
		await wrapper.get(".mana-combobox-clear").trigger("click");
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([null]);
		wrapper.unmount();
	});

	it("names a saved value that no item holds any more", async () => {
		const wrapper = await mountComboBox({
			modelValue: "9",
			unknownLabel: (value: string) => `Deleted channel ${value}`,
		});
		expect(wrapper.get<HTMLInputElement>("input[role='combobox']").element.value).toBe(
			"Deleted channel 9",
		);
		wrapper.unmount();
	});

	it("takes the id of the form field around it, and the disabled state of its form", async () => {
		const wrapper = await mountSuspended(
			defineComponent(
				() => () =>
					h(UForm, { disabled: true, state: {} }, () =>
						h(UFormField, { label: "Log channel", name: "logChannel" }, () =>
							h(ManaComboBox, { items: ITEMS, modelValue: "1" }),
						),
					),
			),
		);
		const input = wrapper.get<HTMLInputElement>("input[role='combobox']");
		const label = wrapper.get("label");
		expect(input.attributes("id")).toBe(label.attributes("for"));
		expect(input.element.disabled).toBe(true);
		expect(wrapper.find(".mana-select-chevron-btn").exists()).toBe(false);
		wrapper.unmount();
	});
});

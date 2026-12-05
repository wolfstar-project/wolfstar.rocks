import { ManaRadioGroup, UFormField } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import { defineComponent, h, nextTick } from "vue";

const items = [
	{ value: "ban", label: "Ban", description: "Removes the member for good." },
	{ value: "kick", label: "Kick" },
	{ value: "mute", label: "Mute", disabled: true },
] as const;

describe("ManaRadioGroup", () => {
	it("checks the model's item and writes the one picked", async () => {
		const wrapper = await mountSuspended(ManaRadioGroup, {
			props: { items, legend: "Action", modelValue: "ban" },
		});
		const radios = wrapper.findAll<HTMLInputElement>('input[type="radio"]');
		expect(wrapper.get("legend").text()).toBe("Action");
		// The legend names the radio group too, not only the fieldset.
		const labelledBy = wrapper.get('[role="radiogroup"]').attributes("aria-labelledby")!;
		expect(wrapper.get(`[id="${labelledBy}"]`).text()).toBe("Action");
		expect(radios.map((radio) => radio.element.checked)).toEqual([true, false, false]);
		expect(radios[2]!.element.disabled).toBe(true);
		// One name, so the arrow keys move the choice between them.
		expect(new Set(radios.map((radio) => radio.element.name)).size).toBe(1);
		// The description reads with its radio.
		const describedBy = radios[0]!.attributes("aria-describedby")!;
		expect(wrapper.get(`[id="${describedBy}"]`).text()).toBe("Removes the member for good.");

		await radios[1]!.setValue(true);
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["kick"]);
		wrapper.unmount();
	});

	it("keeps the choice its parent keeps", async () => {
		const wrapper = await mountSuspended(
			defineComponent(
				() => () =>
					h(ManaRadioGroup, {
						items,
						"ariaLabel": "Action",
						"modelValue": "ban",
						"onUpdate:modelValue": () => {},
					}),
			),
		);
		const radios = wrapper.findAll<HTMLInputElement>('input[type="radio"]');
		await radios[1]!.setValue(true);
		await nextTick();
		expect(radios.map((radio) => radio.element.checked)).toEqual([true, false, false]);
		wrapper.unmount();
	});

	it("takes the name, label and disabled state of the form field around it", async () => {
		const wrapper = await mountSuspended(
			defineComponent(
				() => () =>
					h(UFormField, { label: "Action", name: "action" }, () =>
						h(ManaRadioGroup, { items, modelValue: "ban" }),
					),
			),
		);
		const group = wrapper.get('[role="radiogroup"]');
		const labelId = group.attributes("aria-labelledby")!;
		expect(wrapper.get(`[id="${labelId}"]`).text()).toContain("Action");
		for (const radio of wrapper.findAll('input[type="radio"]')) {
			expect(radio.attributes("name")).toBe("action");
		}
		wrapper.unmount();
	});
});

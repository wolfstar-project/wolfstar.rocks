import { ManaField, ManaNumberInput, UFormField } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";

const mountInput = (modelValue: number) =>
	mountSuspended(ManaNumberInput, {
		attrs: { "aria-label": "Count" },
		props: { max: 20, min: 5, modelValue },
	});

describe("ManaNumberInput", () => {
	it("lets a number below the minimum be typed on the way, and holds it on leaving", async () => {
		const wrapper = await mountInput(10);
		const input = wrapper.get<HTMLInputElement>("input");

		await input.setValue("1");
		expect(wrapper.emitted("update:modelValue")).toBeUndefined();
		await input.setValue("15");
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([15]);

		await input.setValue("3");
		await input.trigger("blur");
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([5]);
		expect(input.element.value).toBe("5");

		await input.setValue("7");
		await input.setValue("");
		await input.trigger("blur");
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([5]);
		expect(input.element.value).toBe("5");
		wrapper.unmount();
	});

	it("steps with its buttons, which stop at the ends of the range", async () => {
		const wrapper = await mountInput(19);
		const [decrease, increase] = wrapper.findAll("button");
		expect(decrease!.attributes("aria-label")).toBe("Decrease");
		expect(increase!.attributes("tabindex")).toBe("-1");

		await increase!.trigger("click");
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([20]);
		await wrapper.setProps({ modelValue: 20 });
		expect(increase!.attributes("disabled")).toBeDefined();

		await decrease!.trigger("click");
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([19]);
		wrapper.unmount();
	});

	it("snaps a number off the step on leaving", async () => {
		const wrapper = await mountInput(10);
		const input = wrapper.get<HTMLInputElement>("input");

		await input.setValue("14.4");
		await input.trigger("blur");
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([14]);
		expect(input.element.value).toBe("14");
		wrapper.unmount();
	});

	it("shows the value its parent kept when the parent rounds it", async () => {
		const Parent = defineComponent(() => {
			const count = ref(14);
			return () =>
				h(ManaNumberInput, {
					"aria-label": "Count",
					"modelValue": count.value,
					"step": 0.5,
					"onUpdate:modelValue": (value: number) => {
						count.value = Math.round(value);
					},
				});
		});
		const wrapper = await mountSuspended(Parent);
		const input = wrapper.get<HTMLInputElement>("input");

		await input.setValue("14.5");
		await input.trigger("blur");
		await nextTick();
		expect(input.element.value).toBe("15");

		// Snapped to 14.5 on leaving, which the parent keeps as 15.
		await input.setValue("14.4");
		await input.trigger("blur");
		await nextTick();
		expect(input.element.value).toBe("15");
		wrapper.unmount();
	});

	it("disables its buttons inside a disabled field", async () => {
		const wrapper = await mountSuspended(
			defineComponent(
				() => () =>
					h(ManaField, { label: "Count", disabled: true }, () =>
						h(ManaNumberInput, { modelValue: 10 }),
					),
			),
		);
		for (const button of wrapper.findAll("button")) {
			expect(button.attributes("disabled")).toBeDefined();
		}
		expect(wrapper.findAll("button")).toHaveLength(2);
		wrapper.unmount();
	});

	it("leaves the form field around it to the input", async () => {
		const wrapper = await mountSuspended(
			defineComponent(
				() => () =>
					h(UFormField, { label: "Count", name: "count" }, () =>
						h(ManaNumberInput, { modelValue: 10 }),
					),
			),
		);
		expect(wrapper.get("input").attributes("name")).toBe("count");
		wrapper.unmount();
	});
});

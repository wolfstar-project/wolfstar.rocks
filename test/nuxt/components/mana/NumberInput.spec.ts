import { ManaNumberInput } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";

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

		await input.setValue("");
		await input.trigger("blur");
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([5]);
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
});

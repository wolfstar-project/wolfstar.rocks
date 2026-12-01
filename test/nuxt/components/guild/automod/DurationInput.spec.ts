import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import DurationInput from "~/components/guild/automod/DurationInput.vue";

describe("GuildAutomodDurationInput", () => {
	it("reads the duration in its unit and writes the amount back in milliseconds", async () => {
		const wrapper = await mountSuspended(DurationInput, {
			props: { label: "For", modelValue: 1_800_000 },
		});
		const amount = wrapper.get<HTMLInputElement>('input[aria-label="For"]');
		expect(amount.element.value).toBe("30");
		expect(wrapper.get("button[role='combobox']").text()).toContain("Minutes");

		await amount.setValue("45");
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([2_700_000]);

		wrapper.unmount();
	});

	it("keeps a duration off the whole unit when it is left unchanged", async () => {
		const wrapper = await mountSuspended(DurationInput, {
			props: { label: "For", modelValue: 1500 },
		});
		const amount = wrapper.get<HTMLInputElement>('input[aria-label="For"]');
		expect(amount.element.value).toBe("1.5");

		await amount.trigger("blur");
		expect(amount.element.value).toBe("1.5");
		expect(wrapper.emitted("update:modelValue")).toBeUndefined();
		wrapper.unmount();
	});

	it("writes the amount back in milliseconds with Nuxt UI's fields", async () => {
		const wrapper = await mountSuspended(DurationInput, {
			props: { label: "For", modelValue: 1_800_000, nuxtUi: true },
		});
		const amount = wrapper.get<HTMLInputElement>('input[aria-label="For"]');
		expect(amount.element.value).toBe("30");
		expect(wrapper.get("button[role='combobox']").text()).toContain("Minutes");

		await amount.setValue("45");
		await amount.trigger("blur");
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([2_700_000]);

		wrapper.unmount();
	});
});

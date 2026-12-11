import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import DurationInput from "~/components/guild/automod/DurationInput.vue";

const mount = (props: { modelValue: number; nuxtUi?: boolean; steps?: number[] }) =>
	mountSuspended(DurationInput, { props: { label: "For", ...props } });

describe("GuildAutomodDurationInput", () => {
	it.each([false, true])(
		"reads a mixed duration and writes it in milliseconds (Nuxt UI: %s)",
		async (nuxtUi) => {
			const wrapper = await mount({ modelValue: 4_800_000, nuxtUi });
			const field = wrapper.get<HTMLInputElement>('input[aria-label="For"]');
			expect(field.element.value).toBe("1h 20m");

			await field.setValue("2h 5m");
			expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([7_500_000]);
			expect(wrapper.text()).toContain("2 hours, 5 minutes");

			wrapper.unmount();
		},
	);

	it("adds a step to the duration with its + button", async () => {
		const wrapper = await mount({ modelValue: 600_000 });
		const addHour = wrapper
			.findAll("button")
			.find((button) => button.text().startsWith("+1h,"));
		if (!addHour) throw new Error("No +1h button");
		expect(addHour.text()).toBe("+1h, Add 1 hour");

		await addHour.trigger("click");
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([4_200_000]);
		await wrapper.setProps({ modelValue: 4_200_000 });
		expect(wrapper.get<HTMLInputElement>("input").element.value).toBe("1h 10m");

		wrapper.unmount();
	});

	it("shows the steps it is given", async () => {
		const wrapper = await mount({ modelValue: 0, steps: [10_000] });
		expect(wrapper.findAll("button").map((button) => button.text())).toEqual([
			"+10s, Add 10 seconds",
		]);
		wrapper.unmount();
	});

	it("puts back the duration it holds when it cannot read the text", async () => {
		const wrapper = await mount({ modelValue: 600_000 });
		const field = wrapper.get<HTMLInputElement>("input");

		await field.setValue("1 ora");
		await field.trigger("blur");
		expect(wrapper.emitted("update:modelValue")).toBeUndefined();
		expect(field.element.value).toBe("10m");
		expect(field.attributes("aria-invalid")).toBe("true");
		const status = wrapper.get(`#${field.attributes("aria-describedby")}`);
		expect(status.text()).toContain("could not read “1 ora”");

		await field.setValue("1h");
		expect(field.attributes("aria-invalid")).toBeUndefined();
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([3_600_000]);

		wrapper.unmount();
	});

	it("keeps a duration off a whole second when it is left unchanged", async () => {
		const wrapper = await mount({ modelValue: 1500 });
		const field = wrapper.get<HTMLInputElement>("input");
		expect(field.element.value).toBe("1.5s");

		await field.trigger("blur");
		expect(field.element.value).toBe("1.5s");
		expect(wrapper.emitted("update:modelValue")).toBeUndefined();
		wrapper.unmount();
	});

	// Enter submits the editor's form without a blur, so it settles the field too.
	it.each([
		["blur", { type: "blur" }],
		["Enter", { type: "keydown", key: "Enter" }],
	] as const)(
		"puts back the duration from before the edit on %s, not one typed on the way",
		async (_name, event) => {
			const wrapper = await mountSuspended(DurationInput, {
				props: {
					"label": "For",
					"modelValue": 600_000,
					"onUpdate:modelValue": (value: number) =>
						wrapper.setProps({ modelValue: value }),
				},
			});
			const field = wrapper.get<HTMLInputElement>("input");

			await field.trigger("focus");
			await field.setValue("1");
			expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([60_000]);
			await field.setValue("1 ora");
			await field.trigger(event.type, "key" in event ? { key: event.key } : {});
			expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([600_000]);
			expect(field.element.value).toBe("10m");

			wrapper.unmount();
		},
	);

	// Enter keeps the focus, so the next edit starts from the settled duration.
	it("puts back the settled duration on a second Enter in the same focus", async () => {
		const wrapper = await mountSuspended(DurationInput, {
			props: {
				"label": "For",
				"modelValue": 600_000,
				"onUpdate:modelValue": (value: number) => wrapper.setProps({ modelValue: value }),
			},
		});
		const field = wrapper.get<HTMLInputElement>("input");

		await field.trigger("focus");
		for (const typed of ["1", "1 ora", "5", "5 xx"]) {
			await field.setValue(typed);
			if (typed.includes(" ")) await field.trigger("keydown", { key: "Enter" });
		}
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([600_000]);
		expect(field.element.value).toBe("10m");

		wrapper.unmount();
	});

	it("writes 0 when the field is emptied", async () => {
		const wrapper = await mount({ modelValue: 600_000 });
		await wrapper.get("input").setValue("");
		expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([0]);
		wrapper.unmount();
	});
});

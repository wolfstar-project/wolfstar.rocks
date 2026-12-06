import type { AntiNukePolicyData, AntiNukePolicyView } from "#shared/utils/anti-nuke";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PolicyCard from "~/components/guild/antinuke/PolicyCard.vue";

const mockToastAdd = vi.fn();
mockNuxtImport("useToast", () => () => ({ add: mockToastAdd }));

const POLICY: AntiNukePolicyView = {
	category: "Channels",
	duration: null,
	enabled: true,
	isDefault: true,
	punishment: "StripRoles",
	threshold: 3,
	window: 60,
};

function actions() {
	return {
		restore: vi.fn(async () => ({
			ok: true as const,
			value: { ...POLICY, isDefault: true },
		})),
		save: vi.fn(async (data: AntiNukePolicyData) => ({
			ok: true as const,
			value: { ...POLICY, ...data, isDefault: false },
		})),
	};
}

// Accessibility audits for GuildAntinukePolicyCard live in test/nuxt/a11y.spec.ts.
describe("GuildAntinukePolicyCard", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("marks a category on the bot's default, and offers no restore for it", async () => {
		const wrapper = await mountSuspended(PolicyCard, {
			props: { actions: actions(), canEdit: true, policy: POLICY },
		});

		expect(wrapper.text()).toContain("Default");
		expect(wrapper.text()).not.toContain("Restore default");
	});

	it("keeps Save off until something changes, and saves the category alone", async () => {
		const handlers = actions();
		const wrapper = await mountSuspended(PolicyCard, {
			props: { actions: handlers, canEdit: true, policy: POLICY },
		});
		const save = wrapper.find("button[aria-label='Save policy for Channels']");
		expect(save.attributes("disabled")).toBeDefined();

		await wrapper.find("input[type='number']").setValue(8);
		await wrapper.find("input[type='number']").trigger("blur");
		expect(save.attributes("disabled")).toBeUndefined();

		await save.trigger("click");
		await vi.waitFor(() => expect(handlers.save).toHaveBeenCalledOnce());
		expect(handlers.save).toHaveBeenCalledWith({
			duration: null,
			enabled: true,
			punishment: "StripRoles",
			threshold: 8,
			window: 60,
		});
		expect(mockToastAdd).toHaveBeenCalledWith(
			expect.objectContaining({ color: "success", title: "Channels policy saved" }),
		);
	});

	it("restores the default of a category that has a policy of its own", async () => {
		const handlers = actions();
		const wrapper = await mountSuspended(PolicyCard, {
			props: {
				actions: handlers,
				canEdit: true,
				policy: { ...POLICY, isDefault: false, threshold: 9 },
			},
		});

		expect(wrapper.text()).toContain("Custom");
		await wrapper.find("button[aria-label='Restore default for Channels']").trigger("click");

		await vi.waitFor(() => expect(handlers.restore).toHaveBeenCalledOnce());
	});

	it("keeps an unsaved edit when the same policy is read again", async () => {
		const wrapper = await mountSuspended(PolicyCard, {
			props: { actions: actions(), canEdit: true, policy: POLICY },
		});
		await wrapper.find("input[type='number']").setValue(8);
		await wrapper.find("input[type='number']").trigger("blur");

		// Saving another category reads every policy again: new objects, same values.
		await wrapper.setProps({ policy: { ...POLICY } });

		expect((wrapper.find("input[type='number']").element as HTMLInputElement).value).toBe("8");
		expect(
			wrapper.find("button[aria-label='Save policy for Channels']").attributes("disabled"),
		).toBeUndefined();
	});

	it("takes a policy that changed elsewhere as the new draft", async () => {
		const wrapper = await mountSuspended(PolicyCard, {
			props: { actions: actions(), canEdit: true, policy: POLICY },
		});
		await wrapper.find("input[type='number']").setValue(8);
		await wrapper.find("input[type='number']").trigger("blur");

		await wrapper.setProps({ policy: { ...POLICY, isDefault: false, threshold: 5 } });

		expect((wrapper.find("input[type='number']").element as HTMLInputElement).value).toBe("5");
	});

	it("shows the policy and no button to a user who cannot edit", async () => {
		const wrapper = await mountSuspended(PolicyCard, {
			props: { actions: actions(), canEdit: false, policy: { ...POLICY, isDefault: false } },
		});

		expect(wrapper.text()).toContain("Channels");
		expect(wrapper.find("button[aria-label^='Save']").exists()).toBe(false);
		expect(wrapper.find("button[aria-label^='Restore']").exists()).toBe(false);
		expect(wrapper.find("input[type='number']").attributes("disabled")).toBeDefined();
	});

	it("says why a refused save was refused, and keeps the draft", async () => {
		const handlers = actions();
		handlers.save.mockResolvedValue({ code: "notTrusted", ok: false } as never);
		const wrapper = await mountSuspended(PolicyCard, {
			props: { actions: handlers, canEdit: true, policy: POLICY },
		});

		await wrapper.find("input[type='number']").setValue(8);
		await wrapper.find("input[type='number']").trigger("blur");
		await wrapper.find("button[aria-label='Save policy for Channels']").trigger("click");

		await vi.waitFor(() =>
			expect(wrapper.find("[role='alert']").text()).toContain(
				"Only the owner and the immune users change a policy.",
			),
		);
		expect(mockToastAdd).not.toHaveBeenCalled();
	});
});

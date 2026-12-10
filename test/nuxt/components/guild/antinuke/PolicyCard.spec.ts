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

	it("offers no window step that passes the one-hour limit, and keeps +1d on the timeout", async () => {
		const wrapper = await mountSuspended(PolicyCard, {
			props: {
				actions: actions(),
				canEdit: true,
				policy: { ...POLICY, duration: 3600, punishment: "Timeout" },
			},
		});
		const groups = wrapper.findAll("[role='group']");
		const steps = (group: number) =>
			groups[group]?.findAll("button").map((button) => button.text().split(",")[0]);

		expect(groups).toHaveLength(2);
		expect(steps(0)).toStrictEqual(["+10s", "+1m", "+10m"]);
		expect(steps(1)).toContain("+1d");
	});

	it("prompts before leaving a dirty policy for another section or server", async () => {
		const guild = "111111111111111111";
		const otherGuild = "222222222222222222";
		const { selectGuild, setSection } = useActiveGuild();
		const { cancelPendingNavigation, goToGuild, goToSection, pendingNavigation, section } =
			useDashboardNavigation();
		const { hasUnsavedPolicyDrafts } = useAntiNukePolicyDrafts();
		selectGuild(guild);
		setSection("antinuke");

		const wrapper = await mountSuspended(PolicyCard, {
			props: { actions: actions(), canEdit: true, policy: POLICY },
		});
		const threshold = wrapper.find<HTMLInputElement>("input[type='number']");
		await threshold.setValue(8);
		await threshold.trigger("blur");
		expect(hasUnsavedPolicyDrafts.value).toBe(true);

		goToSection("channels");
		expect(section.value).toBe("antinuke");
		expect(pendingNavigation.value).toStrictEqual({ section: "channels" });
		cancelPendingNavigation();
		expect(threshold.element.value).toBe("8");

		goToGuild(otherGuild);
		expect(pendingNavigation.value).toStrictEqual({ guildId: otherGuild });
		cancelPendingNavigation();

		wrapper.unmount();
		expect(hasUnsavedPolicyDrafts.value).toBe(false);
		goToSection("channels");
		expect(section.value).toBe("channels");
		selectGuild(null);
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

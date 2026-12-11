import type { GuildData } from "#server/database";
import { ManaNumberInput } from "#components";
import { ConfigurableModerationToggles } from "#shared/utils/settingsDataEntries";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import Moderation from "~/components/guild/settings/Moderation.vue";
import NumberField from "~/components/guild/settings/NumberField.vue";
import { createMockOauthFlattenedGuild } from "~~/test/mocks/discord";
import { createMockGuildData } from "~~/test/mocks/guildData";

const mockGuildSettings = ref<GuildData | undefined>(createMockGuildData("123456789012345678"));
const mockToastAdd = vi.fn();
const mockSetGuildSettingsChanges = vi.fn();
const mockRemoveChange = vi.fn();

mockNuxtImport("useGuildSettings", () => () => ({
	guildSettings: mockGuildSettings,
	originalGuildSettings: ref(mockGuildSettings.value),
	setGuildSettings: vi.fn(),
}));

mockNuxtImport("useGuildSettingsChanges", () => () => ({
	guildSettingsChanges: ref<GuildData | undefined>(undefined),
	setGuildSettingsChanges: mockSetGuildSettingsChanges,
	removeChange: mockRemoveChange,
	resetGuildSettingsChanges: vi.fn(),
	resetCounter: ref(0),
}));

mockNuxtImport("useToast", () => () => ({
	add: mockToastAdd,
}));

mockNuxtImport("useGuildData", () => () => ({
	guildData: ref(createMockOauthFlattenedGuild({ id: "123456789012345678" })),
}));

function getSwitch(wrapper: Awaited<ReturnType<typeof mountSuspended>>, label: string) {
	return wrapper.find(`[aria-label="${label}"]`);
}

function readSwitchState(
	wrapper: Awaited<ReturnType<typeof mountSuspended>>,
	label: string,
): boolean {
	const switchElement = getSwitch(wrapper, label);

	if (!switchElement.exists()) {
		throw new Error(`Switch not found for ${label}`);
	}

	const ariaChecked = switchElement.attributes("aria-checked");
	if (ariaChecked !== undefined) {
		return ariaChecked === "true";
	}

	const ariaPressed = switchElement.attributes("aria-pressed");
	if (ariaPressed !== undefined) {
		return ariaPressed === "true";
	}

	const dataState = switchElement.attributes("data-state");
	if (dataState !== undefined) {
		return dataState === "checked";
	}

	if (switchElement.element instanceof HTMLInputElement) {
		return switchElement.element.checked;
	}

	throw new Error(`Unable to determine switch state for ${label}`);
}

describe("moderation guild settings", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mockGuildSettings.value = createMockGuildData("123456789012345678");

		if (import.meta.client) {
			clearNuxtState();
		}
	});

	it("renders all moderation setting toggles", async () => {
		const wrapper = await mountSuspended(Moderation);

		await nextTick();

		for (const setting of ConfigurableModerationToggles) {
			expect(getSwitch(wrapper, `Toggle ${setting.name}`).exists()).toBeTruthy();
		}
	});

	it("shows section title and description", async () => {
		const wrapper = await mountSuspended(Moderation);

		await nextTick();

		expect(wrapper.text()).toContain("Moderation");
		expect(wrapper.text()).toContain(
			"Where cases are logged, which manual actions open one, and how member reports are reviewed.",
		);
	});

	// Reports are set up next to the cases they can close into, not on a page
	// of their own; the warning thresholds, written at once, and the queue of
	// filed reports follow them.
	it("groups the settings into cards, then the thresholds and the review queue", async () => {
		const wrapper = await mountSuspended(Moderation);

		await nextTick();

		const headings = wrapper.findAll("section h2").map((heading) => heading.text());
		expect(headings).toHaveLength(6);
		expect(headings).toEqual(
			expect.arrayContaining([
				"Cases",
				"Lockdown",
				"Command responses",
				"Reports",
				"Warning thresholds",
				"Review queue",
			]),
		);
		const sectionTitled = (title: string) =>
			wrapper
				.findAll("section")
				.find(
					(section) => section.find("h2").exists() && section.find("h2").text() === title,
				);
		const cases = sectionTitled("Cases");
		const reports = sectionTitled("Reports");
		expect(cases?.text()).toContain("Moderation Logs");
		expect(reports?.text()).toContain("Reports Channel");
		expect(reports?.text()).toContain("Notified Role");
		expect(reports?.text()).toContain("Anonymous Reports");
	});

	it("initializes toggle states from guildSettings", async () => {
		mockGuildSettings.value = createMockGuildData("123456789012345678", {
			moderationTrackTimeouts: true,
		});
		const wrapper = await mountSuspended(Moderation);

		await nextTick();
		await nextTick();

		expect(readSwitchState(wrapper, "Toggle Track Manual Bans")).toBe(false);
		expect(readSwitchState(wrapper, "Toggle Track Manual Timeouts")).toBe(true);
	});

	it("stages only the key a toggle edits", async () => {
		const wrapper = await mountSuspended(Moderation);

		await nextTick();
		await nextTick();

		await getSwitch(wrapper, "Toggle Track Manual Bans").trigger("click");
		await nextTick();

		expect(mockSetGuildSettingsChanges).toHaveBeenLastCalledWith({
			moderationTrackBans: true,
		});
	});

	it("switches the moderation module from the card at the top", async () => {
		const wrapper = await mountSuspended(Moderation);

		await nextTick();
		await nextTick();

		await getSwitch(wrapper, "Toggle Moderation").trigger("click");
		await nextTick();

		expect(mockSetGuildSettingsChanges).toHaveBeenLastCalledWith({
			modulesModeration: false,
		});
	});

	it("syncs state when guildSettings change externally", async () => {
		const wrapper = await mountSuspended(Moderation);

		await nextTick();
		expect(readSwitchState(wrapper, "Toggle Track Manual Bans")).toBe(false);

		mockGuildSettings.value = createMockGuildData("123456789012345678", {
			moderationTrackBans: true,
		});
		await nextTick();
		await nextTick();

		expect(readSwitchState(wrapper, "Toggle Track Manual Bans")).toBe(true);
	});

	it("has correct aria-labels for accessibility", async () => {
		const wrapper = await mountSuspended(Moderation);

		await nextTick();

		for (const setting of ConfigurableModerationToggles) {
			const switchElement = getSwitch(wrapper, `Toggle ${setting.name}`);

			expect(switchElement.exists()).toBeTruthy();
			expect(switchElement.attributes("aria-label")).toBe(`Toggle ${setting.name}`);
		}
	});

	it("asks for the confirm window of a recent case in minutes, from the saved settings", async () => {
		mockGuildSettings.value = createMockGuildData("123456789012345678", {
			moderationConfirmRecentMinutes: 5,
		});
		const wrapper = await mountSuspended(Moderation);

		await nextTick();
		await nextTick();

		const field = wrapper.findComponent(NumberField);
		expect(field.text()).toContain("Confirm a Second Action");
		expect(field.text()).toContain("minutes");
		expect(field.find("input").element.value).toBe("5");
	});

	it("holds a confirm window past the range to its end before staging it", async () => {
		const wrapper = await mountSuspended(Moderation);

		await nextTick();
		await nextTick();

		const input = wrapper.findComponent(NumberField).findComponent(ManaNumberInput);
		input.vm.$emit("update:modelValue", 99);
		await nextTick();
		await nextTick();

		expect(mockSetGuildSettingsChanges).toHaveBeenLastCalledWith({
			moderationConfirmRecentMinutes: 60,
		});
	});

	it("shows a saved command response, and stages an emptied one as the bot's own line", async () => {
		mockGuildSettings.value = createMockGuildData("123456789012345678", {
			messagesResponseBan: "{user} was banned for {reason}.",
		});
		const wrapper = await mountSuspended(Moderation);

		await nextTick();
		await nextTick();

		const field = wrapper
			.findAllComponents({ name: "UFormField" })
			.find((candidate) => candidate.text().includes("Ban Response"));
		const input = field?.find("input");
		expect(input?.element.value).toBe("{user} was banned for {reason}.");
		expect(field?.text()).toContain("31/200");

		await input?.setValue("");
		await nextTick();

		expect(mockSetGuildSettingsChanges).toHaveBeenLastCalledWith({
			messagesResponseBan: null,
		});
	});

	it("stages a typed command response as it is written", async () => {
		const wrapper = await mountSuspended(Moderation);

		await nextTick();
		await nextTick();

		const input = wrapper
			.findAllComponents({ name: "UFormField" })
			.find((candidate) => candidate.text().includes("Kick Response"))
			?.find("input");
		await input?.setValue("{user} is out ");
		await nextTick();

		expect(mockSetGuildSettingsChanges).toHaveBeenLastCalledWith({
			messagesResponseKick: "{user} is out ",
		});
	});

	it("offers the lockdown channels in a card of their own", async () => {
		const wrapper = await mountSuspended(Moderation);

		await nextTick();
		await nextTick();

		const lockdown = wrapper
			.findAll("section")
			.find(
				(section) =>
					section.find("h2").exists() && section.find("h2").text() === "Lockdown",
			);
		expect(lockdown?.text()).toContain("Lockdown Channels");
		expect(lockdown?.text()).toContain("No lockdown channels");
	});

	it("says when more lockdown channels are picked than a lockdown takes", async () => {
		mockGuildSettings.value = createMockGuildData("123456789012345678", {
			moderationLockdownChannels: Array.from({ length: 26 }, (_, index) =>
				String(100_000_000_000_000_000n + BigInt(index)),
			),
		});
		const wrapper = await mountSuspended(Moderation);

		await nextTick();
		await nextTick();

		expect(wrapper.text()).toContain("A lockdown takes at most 25 channels.");
	});

	it("says when more blocked reporters are picked than the settings keep", async () => {
		mockGuildSettings.value = createMockGuildData("123456789012345678", {
			reportsBlockedUsers: Array.from({ length: 251 }, (_, index) =>
				String(100_000_000_000_000_000n + BigInt(index)),
			),
		});
		const wrapper = await mountSuspended(Moderation);

		await nextTick();
		await nextTick();

		expect(wrapper.text()).toContain("At most 250 members can be blocked.");
		// 251 member chips take a few seconds to draw on a busy runner.
	}, 20_000);
});

import type { GuildData } from "#server/database";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import AntiRaid from "~/components/guild/settings/AntiRaid.vue";
import { createMockOauthFlattenedGuild } from "~~/test/mocks/discord";
import { createMockGuildData } from "~~/test/mocks/guildData";

const GUILD_ID = "123456789012345678";
const LOCKDOWN_CHANNEL = "234567890123456789";

const mockGuildSettings = ref<GuildData | undefined>(createMockGuildData(GUILD_ID));
const mockGoToSection = vi.fn();

mockNuxtImport("useGuildSettings", () => () => ({
	guildSettings: mockGuildSettings,
	originalGuildSettings: ref(mockGuildSettings.value),
	setGuildSettings: vi.fn(),
}));

mockNuxtImport("useGuildSettingsChanges", () => () => ({
	guildSettingsChanges: ref<GuildData | undefined>(undefined),
	setGuildSettingsChanges: vi.fn(),
	removeChange: vi.fn(),
	resetGuildSettingsChanges: vi.fn(),
	resetCounter: ref(0),
}));

mockNuxtImport("useGuildData", () => () => ({
	guildData: ref(createMockOauthFlattenedGuild({ id: GUILD_ID })),
}));

mockNuxtImport("useDashboardNavigation", () => () => ({ goToSection: mockGoToSection }));

async function mountWith(settings: Partial<GuildData>) {
	mockGuildSettings.value = createMockGuildData(GUILD_ID, settings);
	const wrapper = await mountSuspended(AntiRaid);
	await nextTick();
	return wrapper;
}

const VERIFICATION_NOTICE = "Verification cannot hold members";
const CHANNELS_NOTICE = "No lockdown channels";

describe("anti-raid guild settings", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		if (import.meta.client) {
			clearNuxtState();
		}
	});

	it("says nothing is missing while the module is off", async () => {
		const wrapper = await mountWith({ antiRaidLockdown: true });

		expect(wrapper.text()).toContain("Off. The Anti-Raid counts no joins");
		expect(wrapper.text()).not.toContain(VERIFICATION_NOTICE);
		expect(wrapper.text()).not.toContain(CHANNELS_NOTICE);
	});

	it("shows the threshold and the window it starts raid mode at", async () => {
		const wrapper = await mountWith({
			antiRaidEnabled: true,
			antiRaidThreshold: 25,
			antiRaidWindow: 45,
			antiRaidKickMembers: true,
		});

		expect(wrapper.text()).toContain(
			"Raid mode starts when 25 members join within 45 seconds.",
		);
	});

	// Held members wait at a stage, so the verification has to be on unless they are kicked.
	it("asks for the verification while new members are held, and opens the Verification", async () => {
		const wrapper = await mountWith({ antiRaidEnabled: true, verificationEnabled: false });

		expect(wrapper.text()).toContain(VERIFICATION_NOTICE);
		const open = wrapper
			.findAll("button")
			.find((button) => button.text() === "Open Verification");
		await open?.trigger("click");
		expect(mockGoToSection).toHaveBeenCalledWith("verification");
	});

	it("needs no verification when new members are kicked", async () => {
		const wrapper = await mountWith({
			antiRaidEnabled: true,
			antiRaidKickMembers: true,
			verificationEnabled: false,
		});

		expect(wrapper.text()).not.toContain(VERIFICATION_NOTICE);
	});

	it("asks for lockdown channels when the lockdown or the slowmode has none to act on", async () => {
		const lockdown = await mountWith({ antiRaidEnabled: true, antiRaidLockdown: true });
		expect(lockdown.text()).toContain(CHANNELS_NOTICE);

		const slowmode = await mountWith({ antiRaidEnabled: true, antiRaidSlowmode: 10 });
		expect(slowmode.text()).toContain(CHANNELS_NOTICE);

		const ready = await mountWith({
			antiRaidEnabled: true,
			antiRaidLockdown: true,
			moderationLockdownChannels: [LOCKDOWN_CHANNEL],
		});
		expect(ready.text()).not.toContain(CHANNELS_NOTICE);
	});
});

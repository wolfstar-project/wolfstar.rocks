import type { GuildData } from "#server/database";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import TrustCheck from "~/components/guild/verification/TrustCheck.vue";
import { createMockOauthFlattenedGuild } from "~~/test/mocks/discord";
import { createMockGuildData } from "~~/test/mocks/guildData";

const GUILD_ID = "254360814063058944";

const mockGuildSettings = ref<GuildData | undefined>(undefined);
const mockOriginalGuildSettings = ref<GuildData | undefined>(undefined);
const mockSetGuildSettingsChanges = vi.fn();
const mockCopy = vi.fn();

mockNuxtImport("useGuildSettings", () => () => ({
	guildSettings: mockGuildSettings,
	originalGuildSettings: mockOriginalGuildSettings,
	setGuildSettings: vi.fn(),
}));

mockNuxtImport("useGuildSettingsChanges", () => () => ({
	guildSettingsChanges: ref<GuildData | undefined>(undefined),
	removeChange: vi.fn(),
	resetCounter: ref(0),
	resetGuildSettingsChanges: vi.fn(),
	setGuildSettingsChanges: mockSetGuildSettingsChanges,
}));

mockNuxtImport("useGuildData", () => () => ({
	guildData: ref(createMockOauthFlattenedGuild({ id: GUILD_ID })),
}));

mockNuxtImport("useClipboard", () => () => ({ copied: ref(false), copy: mockCopy }));

function settings(overrides: Partial<GuildData> = {}) {
	const value = createMockGuildData(GUILD_ID, {
		verificationEnabled: true,
		verificationMinimumTrust: 2,
		...overrides,
	});
	mockGuildSettings.value = value;
	mockOriginalGuildSettings.value = structuredClone(value);
}

async function mountCard() {
	const wrapper = await mountSuspended(TrustCheck);
	await nextTick();
	await nextTick();
	return wrapper;
}

/** What the form staged last, merged over the earlier stagings. */
function staged(): Partial<GuildData> {
	return Object.assign({}, ...mockSetGuildSettingsChanges.mock.calls.map(([changes]) => changes));
}

// Accessibility audits for the Verification components live in test/nuxt/a11y.spec.ts.
describe("GuildVerificationTrustCheck", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		settings();
	});

	it("shows the link of the guild's page and copies it", async () => {
		const wrapper = await mountCard();

		const link = wrapper.get(`a[href$="/verify/${GUILD_ID}"]`);
		expect(link.text()).toMatch(new RegExp(`/verify/${GUILD_ID}$`));
		expect(link.text()).not.toMatch(/^https?:/);

		const copy = wrapper.findAll("button").find((button) => button.text() === "Copy link");
		await copy!.trigger("click");
		expect(mockCopy).toHaveBeenCalledWith(link.attributes("href"), expect.any(Object));
	});

	it("offers the three minimums as a radio group, the saved one picked", async () => {
		const wrapper = await mountCard();

		const radios = wrapper.findAll('input[type="radio"]');
		expect(radios).toHaveLength(3);
		expect(wrapper.text()).toContain("Low trust");
		expect(wrapper.text()).toContain("Very trusted");
		const picked = radios.filter((radio) => (radio.element as HTMLInputElement).checked);
		expect(picked).toHaveLength(1);
		expect(radios.indexOf(picked[0]!)).toBe(1);
	});

	it("stages the checks of the page", async () => {
		const wrapper = await mountCard();

		await wrapper
			.get('[role="switch"][name="verificationCaptcha"], [role="switch"]')
			.trigger("click");
		await nextTick();
		await nextTick();

		expect(staged().verificationCaptcha).toBe(
			!mockOriginalGuildSettings.value?.verificationCaptcha,
		);
	});
});

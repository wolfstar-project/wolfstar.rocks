import type { GuildData } from "#server/database";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount } from "@vue/test-utils";
import { http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import Reports from "~/components/guild/settings/Reports.vue";
import { createMockOauthFlattenedGuild } from "~~/test/mocks/discord";
import { createMockGuildData } from "~~/test/mocks/guildData";
import { jsonResolver, server } from "~~/test/nuxt/msw";

const GUILD_ID = "123456789012345678";

const mockGuildSettings = ref<GuildData | undefined>(createMockGuildData(GUILD_ID));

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

server.use(
	http.get(
		`/api/guilds/${GUILD_ID}/reports`,
		jsonResolver(() => ({
			entries: [
				{
					action: null,
					attachments: [],
					caseId: null,
					channelId: null,
					closedAt: null,
					content: null,
					createdAt: "2026-10-14T12:32:00.000Z",
					id: "412",
					messageId: null,
					reason: "Spamming links",
					status: "Open",
					targetId: "223456789012345678",
					targetTag: "loud-user",
					moderator: null,
					reporter: {
						id: "300000000000000001",
						kind: "member",
						member: {
							deaf: false,
							flags: 0,
							joined_at: "",
							mute: false,
							roles: [],
							user: {
								avatar: null,
								discriminator: "0",
								global_name: null,
								id: "300000000000000001",
								username: "flamey",
							},
						},
					},
				},
			],
			total: 1,
		})),
	),
);

enableAutoUnmount(afterEach);

async function mountWith(settings: Partial<GuildData> = {}) {
	mockGuildSettings.value = createMockGuildData(GUILD_ID, settings);
	const wrapper = await mountSuspended(Reports);
	await nextTick();
	return wrapper;
}

function tab(wrapper: Awaited<ReturnType<typeof mountWith>>, label: string) {
	const found = wrapper.findAll('[role="tab"]').find((item) => item.text() === label);
	if (!found) {
		throw new Error(`No tab labelled ${label}`);
	}
	return found;
}

describe("reports guild settings", () => {
	beforeEach(() => {
		if (import.meta.client) {
			clearNuxtState();
		}
		useActiveGuild().selectGuild(GUILD_ID);
	});

	it("puts the module's switch above two tabs, on the settings first", async () => {
		const wrapper = await mountWith({ modulesReports: true });

		expect(wrapper.find('[aria-label="Toggle Reports"]').exists()).toBe(true);
		expect(wrapper.findAll('[role="tab"]').map((item) => item.text())).toEqual([
			"Settings",
			"Reports",
		]);
		expect(tab(wrapper, "Settings").attributes("aria-selected")).toBe("true");
		expect(wrapper.text()).toContain("Reports Channel");
		expect(wrapper.text()).toContain("Anonymous Reports");
		expect(wrapper.find("table").exists()).toBe(false);
	});

	it("shows the reports to review on the second tab", async () => {
		const wrapper = await mountWith();

		await tab(wrapper, "Reports").trigger("click");

		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(1));
		expect(wrapper.text()).toContain("@loud-user");
		expect(wrapper.text()).not.toContain("Reports Channel");
	});

	it("says when more blocked reporters are picked than the settings keep", async () => {
		const wrapper = await mountWith({
			reportsBlockedUsers: Array.from({ length: 251 }, (_, index) =>
				String(100_000_000_000_000_000n + BigInt(index)),
			),
		});
		await nextTick();

		expect(wrapper.text()).toContain("At most 250 members can be blocked.");
		// 251 member chips take a few seconds to draw on a busy runner.
	}, 20_000);
});

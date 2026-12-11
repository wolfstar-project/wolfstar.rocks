import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { beforeEach, describe, expect, it } from "vitest";
import { computed, ref } from "vue";
import CasesPanel from "~/components/guild/cases/Panel.vue";
import { createMockGuildData } from "~~/test/mocks/guildData";

const GUILD_ID = "123456789012345678";

// The table has its own spec; here it only has to stay out of the way.
mockNuxtImport("useModerationLog", () => () => ({
	entries: computed(() => []),
	total: computed(() => 0),
	status: ref("success"),
	refresh: () => Promise.resolve(),
}));

describe("CasesPanel", () => {
	beforeEach(() => {
		clearNuxtState();
		useActiveGuild().selectGuild(GUILD_ID);
	});

	it("says that punishments given by hand are not tracked while all four switches are off", async () => {
		useGuildSettings().setGuildSettings(createMockGuildData(GUILD_ID));

		const panel = await mountSuspended(CasesPanel);

		expect(panel.text()).toContain("Punishments given by hand are not tracked");
		expect(panel.text()).toContain("Open moderation settings");
	});

	it.each([
		"moderationTrackBans",
		"moderationTrackTimeouts",
		"moderationTrackKicks",
		"moderationTrackRoles",
	] as const)("stays quiet once %s is on", async (key) => {
		useGuildSettings().setGuildSettings(createMockGuildData(GUILD_ID, { [key]: true }));

		const panel = await mountSuspended(CasesPanel);

		expect(panel.text()).not.toContain("not tracked");
	});

	it("stays quiet until the settings are read", async () => {
		const panel = await mountSuspended(CasesPanel);

		expect(panel.text()).not.toContain("not tracked");
	});
});

import { mountSuspended } from "@nuxt/test-utils/runtime";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import { createMockGuildData } from "~~/test/mocks/guildData";
import { errorResponse, server } from "~~/test/nuxt/msw";

const GUILD_ID = "123456789012345678";
const OTHER_ID = "223456789012345678";

let mode: "ok" | "fail" = "ok";

server.use(
	http.patch(`/api/guilds/${GUILD_ID}/settings`, () => {
		if (mode === "fail") return errorResponse({ statusCode: 500 });
		return HttpResponse.json(createMockGuildData(GUILD_ID, { language: "it-IT" }));
	}),
);

async function setup() {
	let saver!: ReturnType<typeof useSaveGuildSettings>;
	await mountSuspended(
		defineComponent({
			setup() {
				saver = useSaveGuildSettings();
				return () => h("div");
			},
		}),
	);
	return { saver };
}

describe("useSaveGuildSettings", () => {
	beforeEach(() => {
		mode = "ok";
		clearNuxtState();
		useActiveGuild().selectGuild(OTHER_ID);
		useGuildSettings().setGuildSettings(createMockGuildData(GUILD_ID), GUILD_ID);
	});

	it("stores the answer under the server it was for, not the one open by now", async () => {
		const { saver } = await setup();

		await expect(saver.save(GUILD_ID, { language: "it-IT" })).resolves.toBe(true);

		// Reads the store of the server the write was for.
		useActiveGuild().selectGuild(GUILD_ID);
		expect(useGuildSettings().guildSettings.value?.language).toBe("it-IT");
	});

	it("reports a refused save and leaves the settings as they were", async () => {
		mode = "fail";
		const { saver } = await setup();

		await expect(saver.save(GUILD_ID, { language: "it-IT" })).resolves.toBe(false);

		useActiveGuild().selectGuild(GUILD_ID);
		expect(useGuildSettings().guildSettings.value?.language).toBe("en-US");
	});
});

import { mountSuspended } from "@nuxt/test-utils/runtime";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { errorResponse, server } from "~~/test/nuxt/msw";
import { mockAuth } from "../utils/auth";

mockAuth({ name: "Wolf" });
enablePersistedCacheInTests("cache-experiments");

const GUILD = "123456789012345678";
const OTHER = "223456789012345678";

server.use(
	http.all(`/api/guilds/${GUILD}/experiments`, () =>
		HttpResponse.json({
			settings: ["logsComponentsLayout"],
		}),
	),
);
server.use(
	http.all(`/api/guilds/${OTHER}/experiments`, () =>
		errorResponse({ status: 503, statusMessage: "Ring is down" }),
	),
);

async function setup(guildId: Ref<string | null>) {
	let experiments!: ReturnType<typeof useGuildExperiments>;
	const wrapper = await mountSuspended(
		defineComponent({
			setup() {
				experiments = useGuildExperiments(guildId);
				return () => h("div");
			},
		}),
	);
	return { experiments, wrapper };
}

describe("useGuildExperiments", () => {
	beforeEach(() => {
		clearPersistedCache();
		clearNuxtData();
	});

	it("offers nothing without a server, and asks nobody", async () => {
		const { experiments, wrapper } = await setup(ref(null));

		expect(experiments.settings.value).toStrictEqual([]);
		expect(experiments.isAvailable("logsComponentsLayout")).toBe(false);
		wrapper.unmount();
	});

	it("offers the settings the server is in", async () => {
		const { experiments, wrapper } = await setup(ref(GUILD));

		await vi.waitFor(() =>
			expect(experiments.settings.value).toStrictEqual(["logsComponentsLayout"]),
		);
		expect(experiments.isAvailable("logsComponentsLayout")).toBe(true);
		wrapper.unmount();
	});

	it("offers nothing when the list cannot be read", async () => {
		const { experiments, wrapper } = await setup(ref(OTHER));

		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(experiments.settings.value).toStrictEqual([]);
		expect(experiments.isAvailable("logsComponentsLayout")).toBe(false);
		wrapper.unmount();
	});

	it("reads the list of the server it moves to", async () => {
		const guildId = ref<string | null>(OTHER);
		const { experiments, wrapper } = await setup(guildId);
		expect(experiments.settings.value).toStrictEqual([]);

		guildId.value = GUILD;

		await vi.waitFor(() => expect(experiments.isAvailable("logsComponentsLayout")).toBe(true));
		wrapper.unmount();
	});
});

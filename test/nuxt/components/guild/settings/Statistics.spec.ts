import type { GuildStatistics } from "#shared/utils/statistics";
import type { VueWrapper } from "@vue/test-utils";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Statistics from "~/components/guild/settings/Statistics.vue";
import { createMockOauthFlattenedGuild } from "~~/test/mocks/discord";
import { server } from "~~/test/nuxt/msw";

const GUILD_ID = "123456789012345678";
const URL_PATH = `/api/guilds/${GUILD_ID}/statistics`;

const mockGuildData = ref(createMockOauthFlattenedGuild({ id: GUILD_ID, name: "Wolf Den" }));
mockNuxtImport("useGuildData", () => () => ({ guildData: mockGuildData }));

const mockGoToSection = vi.fn();
mockNuxtImport("useDashboardNavigation", () => () => ({ goToSection: mockGoToSection }));

function statistics(days: number, overrides: Partial<GuildStatistics> = {}): GuildStatistics {
	const keys = Array.from(
		{ length: days },
		(_, index) => `2026-12-${String(index + 1).padStart(2, "0")}`,
	);
	const zeros = keys.map(() => 0);
	return {
		cases: {
			daily: keys.map((_, index) => (index === 0 ? 4 : 0)),
			total: 4,
			types: [
				{ count: 3, type: "Warning", undo: false },
				{ count: 1, type: "Ban", undo: true },
			],
		},
		commands: {
			daily: zeros,
			dailyFailed: zeros,
			failed: 2,
			latency: { median: 120, p95: 480 },
			top: [{ failed: 2, name: "ban", total: 9 }],
			total: 9,
		},
		days: keys,
		incidents: { total: 1 },
		reports: { total: 3 },
		timeZone: "Europe/Rome",
		...overrides,
	};
}

let answer: (days: number) => Response;
const queries: Array<URLSearchParams> = [];

server.use(
	http.get(URL_PATH, ({ request }) => {
		const query = new URL(request.url).searchParams;
		queries.push(query);
		return answer(Number(query.get("days")));
	}),
);

const statText = (wrapper: VueWrapper, label: string) =>
	wrapper
		.findAll("dl > div")
		.find((card) => card.find("dt").text() === label)
		?.findAll("dd")
		.map((dd) => dd.text());

describe("Statistics section", () => {
	beforeEach(() => {
		clearNuxtState();
		clearNuxtData();
		queries.length = 0;
		mockGoToSection.mockReset();
		answer = (days) => HttpResponse.json(statistics(days));
	});

	it("shows the totals of the last 30 days the server counted", async () => {
		const wrapper = await mountSuspended(Statistics);

		await vi.waitFor(() => expect(statText(wrapper, "Cases")?.[0]).toBe("4"));
		expect(queries.at(-1)?.get("days")).toBe("30");
		expect(statText(wrapper, "Command runs")).toStrictEqual(["9", "2 failed"]);
		expect(statText(wrapper, "Reports received")?.[0]).toBe("3");
		expect(statText(wrapper, "Anti-Nuke incidents")?.[0]).toBe("1");
		expect(statText(wrapper, "Median response time")).toStrictEqual([
			"120 ms",
			"95% under 480 ms",
		]);
		expect(wrapper.text()).toContain("Warning");
		expect(wrapper.text()).toContain("/ban");
		expect(wrapper.text()).toContain("Europe/Rome");
	});

	it("asks for the window the admin picks, and marks it pressed", async () => {
		const wrapper = await mountSuspended(Statistics);
		await vi.waitFor(() => expect(statText(wrapper, "Cases")).toBeDefined());

		const week = wrapper.findAll("button").find((button) => button.text() === "7 days");
		expect(week).toBeDefined();
		await week?.trigger("click");

		await vi.waitFor(() => expect(queries.at(-1)?.get("days")).toBe("7"));
		expect(week?.attributes("aria-pressed")).toBe("true");
	});

	it("shows no response time when no run recorded one", async () => {
		answer = (days) =>
			HttpResponse.json(
				statistics(days, {
					commands: { ...statistics(days).commands, latency: null },
				}),
			);
		const wrapper = await mountSuspended(Statistics);

		await vi.waitFor(() => expect(statText(wrapper, "Cases")).toBeDefined());
		expect(statText(wrapper, "Median response time")).toBeUndefined();
	});

	it("offers the history when a window holds no case and no command run", async () => {
		const quiet = statistics(30);
		answer = () =>
			HttpResponse.json({
				...quiet,
				cases: { daily: quiet.days.map(() => 0), total: 0, types: [] },
				commands: { ...quiet.commands, failed: 0, latency: null, top: [], total: 0 },
			});
		const wrapper = await mountSuspended(Statistics);

		await vi.waitFor(() => expect(wrapper.text()).toContain("No cases in the last 30 days."));
		expect(wrapper.text()).toContain("No command runs in the last 30 days.");
		const open = wrapper
			.findAll("button")
			.find((button) => button.text() === "Open command history");
		await open?.trigger("click");
		expect(mockGoToSection).toHaveBeenCalledWith("logs");
	});

	it("says the statistics could not load, and loads them again", async () => {
		answer = () => HttpResponse.json({ message: "boom" }, { status: 500 });
		const wrapper = await mountSuspended(Statistics);

		await vi.waitFor(() => expect(wrapper.find("[role='alert']").exists()).toBe(true));

		answer = (days) => HttpResponse.json(statistics(days));
		const retry = wrapper
			.findAll("button")
			.find((button) => button.text() === "Load statistics again");
		await retry?.trigger("click");

		await vi.waitFor(() => expect(statText(wrapper, "Cases")?.[0]).toBe("4"));
	});
});

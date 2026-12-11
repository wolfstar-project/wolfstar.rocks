import type { ReportEntry } from "#shared/types/report";
import { GuildReviewQueue } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount } from "@vue/test-utils";
import { http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockOauthFlattenedGuild } from "~~/test/mocks/discord";
import { errorResponse, jsonResolver, server } from "~~/test/nuxt/msw";

const GUILD_ID = "123456789012345678";

function report(
	id: string,
	status: ReportEntry["status"],
	targetTag: string,
	overrides: Partial<ReportEntry> = {},
): ReportEntry {
	return {
		action: null,
		attachments: [],
		caseId: null,
		channelId: null,
		closedAt: null,
		content: null,
		createdAt: "2026-10-14T12:32:00.000Z",
		id,
		messageId: null,
		reason: `Reason ${id}`,
		status,
		targetId: "223456789012345678",
		targetTag,
		...overrides,
	};
}

const REPORTS = [
	report("412", "Open", "loud-user", {
		attachments: ["https://cdn.discordapp.com/a.png"],
		channelId: "323456789012345678",
		content: "buy followers here",
		messageId: "423456789012345678",
	}),
	report("411", "Actioned", "griefer42", {
		action: "ban",
		caseId: 7,
		closedAt: "2026-10-14T13:00:00.000Z",
	}),
	report("409", "Open", "adbot_x"),
];

const requestedStatuses: (string | undefined)[] = [];
const requestedSearches: (string | undefined)[] = [];
const requestedOffsets: number[] = [];
/** How many reports the server says it has, when more than the page it answers with. */
let serverTotal: number | null = null;
let failReads = false;

server.use(
	http.get(
		`/api/guilds/${GUILD_ID}/reports`,
		jsonResolver((request) => {
			const status = Object.fromEntries(new URL(request.url).searchParams)["status"] as
				| string
				| undefined;
			requestedStatuses.push(status);
			const q = Object.fromEntries(new URL(request.url).searchParams)["q"] as
				| string
				| undefined;
			requestedSearches.push(q);
			if (failReads) throw errorResponse({ statusCode: 500, statusMessage: "Down" });
			requestedOffsets.push(
				Number(Object.fromEntries(new URL(request.url).searchParams)["offset"] ?? 0),
			);
			const entries = REPORTS.filter(
				(entry) =>
					(!status || entry.status === status) &&
					(!q || entry.targetTag.includes(q) || entry.reason.includes(q)),
			);
			return { entries, total: serverTotal ?? entries.length };
		}),
	),
);

// A queue left mounted would answer the next test's reads from its own.
enableAutoUnmount(afterEach);

// Accessibility audits for GuildReviewQueue live in test/nuxt/a11y.spec.ts.
describe("GuildReviewQueue", () => {
	beforeEach(() => {
		requestedStatuses.length = 0;
		requestedSearches.length = 0;
		requestedOffsets.length = 0;
		serverTotal = null;
		failReads = false;
		clearNuxtState();
		clearNuxtData();
		useActiveGuild().selectGuild(GUILD_ID);
		useGuildData().setGuildData(createMockOauthFlattenedGuild({ id: GUILD_ID }));
	});

	// A failure that read as a queue with no report would hide the reports.
	it("says the reports could not be loaded, and loads them again", async () => {
		failReads = true;
		const wrapper = await mountSuspended(GuildReviewQueue);

		await vi.waitFor(() => expect(wrapper.text()).toContain("Could not load the reports."));
		expect(wrapper.find(".review-empty").exists()).toBe(false);

		failReads = false;
		const retry = wrapper.findAll("button").find((button) => button.text() === "Try again");
		await retry!.trigger("click");
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(2));
	});

	it("reaches the older reports a page at a time", async () => {
		serverTotal = 60;
		const wrapper = await mountSuspended(GuildReviewQueue);
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr").length).toBeGreaterThan(0));

		const next = () => wrapper.find('nav button[data-slot="next"]');
		await vi.waitFor(() => expect(next().exists()).toBe(true));
		await next().trigger("click");

		await vi.waitFor(() => expect(requestedOffsets).toContain(25));
	});

	// Reports closed in Discord meanwhile: the page shown no longer exists.
	it("goes back to the last page when a refresh leaves fewer pages", async () => {
		serverTotal = 60;
		const wrapper = await mountSuspended(GuildReviewQueue);
		const next = () => wrapper.find('nav button[data-slot="next"]');
		await vi.waitFor(() => expect(next().exists()).toBe(true));
		await next().trigger("click");
		await vi.waitFor(() => expect(requestedOffsets).toContain(25));

		serverTotal = 10;
		requestedOffsets.length = 0;
		const refreshButton = () => wrapper.get('button[aria-label="Refresh reports"]');
		await vi.waitFor(() => expect(refreshButton().attributes("disabled")).toBeUndefined());
		await refreshButton().trigger("click");
		await vi.waitFor(() => expect(requestedOffsets.at(-1)).toBe(0));
	});

	it("opens on the open reports, newest first", async () => {
		const wrapper = await mountSuspended(GuildReviewQueue);

		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(2));
		const rows = wrapper.findAll("tbody tr").map((row) => row.text());
		expect(rows[0]).toContain("412");
		expect(rows[0]).toContain("@loud-user");
		expect(rows[1]).toContain("@adbot_x");
		expect(wrapper.get('button[aria-pressed="true"]').text()).toBe("Open");
		expect(requestedStatuses).toContain("Open");
	});

	it("shows every report under All and asks for no status", async () => {
		const wrapper = await mountSuspended(GuildReviewQueue);

		const all = wrapper
			.findAll("button[aria-pressed]")
			.find((button) => button.text() === "All");
		await all!.trigger("click");

		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(3));
		expect(wrapper.text()).toContain("Actioned");
		expect(requestedStatuses).toContain(undefined);
	});

	it("says when no report has the status picked", async () => {
		const wrapper = await mountSuspended(GuildReviewQueue);

		const dismissed = wrapper
			.findAll("button[aria-pressed]")
			.find((button) => button.text() === "Dismissed");
		await dismissed!.trigger("click");

		await vi.waitFor(() => expect(wrapper.text()).toContain("Nothing in this bucket"));
		expect(wrapper.find("table").exists()).toBe(false);
	});

	it("asks the server for what is typed in the search, and says when nothing matches", async () => {
		const wrapper = await mountSuspended(GuildReviewQueue);
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(2));

		await wrapper.get('input[type="search"]').setValue("adbot");
		await vi.waitFor(() => expect(requestedSearches).toContain("adbot"));
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(1));
		expect(wrapper.text()).toContain("@adbot_x");

		await wrapper.get('input[type="search"]').setValue("nobody");
		await vi.waitFor(() => expect(wrapper.text()).toContain("No report found"));
		expect(wrapper.find("table").exists()).toBe(false);
	});

	it("opens the details of a report: the message, and how it was closed", async () => {
		const wrapper = await mountSuspended(GuildReviewQueue);
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(2));

		const toggle = wrapper.get('button[aria-label="Show the details of report 412"]');
		expect(toggle.attributes("aria-expanded")).toBe("false");
		await toggle.trigger("click");

		await vi.waitFor(() => expect(wrapper.text()).toContain("buy followers here"));
		expect(toggle.attributes("aria-expanded")).toBe("true");
		expect(wrapper.text()).toContain("1 attachment");
		const link = wrapper.get("a.review-link");
		expect(link.attributes("href")).toBe(
			`https://discord.com/channels/${GUILD_ID}/323456789012345678/423456789012345678`,
		);
		expect(link.attributes("rel")).toContain("noopener");

		await toggle.trigger("click");
		await vi.waitFor(() => expect(wrapper.text()).not.toContain("buy followers here"));
	});

	it("tells the case an actioned report opened", async () => {
		const wrapper = await mountSuspended(GuildReviewQueue);
		const all = wrapper
			.findAll("button[aria-pressed]")
			.find((button) => button.text() === "All");
		await all!.trigger("click");
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(3));

		await wrapper.get('button[aria-label="Show the details of report 411"]').trigger("click");

		await vi.waitFor(() => expect(wrapper.text()).toContain("Actioned with ban, case #7"));
	});
});

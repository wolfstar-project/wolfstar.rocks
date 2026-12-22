import type { ReportEntry } from "#shared/types/report";
import type { APIGuildMember, GuildMemberFlags } from "discord-api-types/v10";
import { GuildReportsQueue, ManaSelect } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { enableAutoUnmount } from "@vue/test-utils";
import { http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockOauthFlattenedGuild } from "~~/test/mocks/discord";
import { errorResponse, jsonResolver, server } from "~~/test/nuxt/msw";

const GUILD_ID = "123456789012345678";

function guildMember(id: string, username: string): APIGuildMember {
	return {
		deaf: false,
		flags: 0 as GuildMemberFlags,
		joined_at: "",
		mute: false,
		roles: [],
		user: { avatar: null, discriminator: "0", global_name: null, id, username },
	};
}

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
		moderatorId: null,
		moderatorMember: null,
		reason: `Reason ${id}`,
		reporterId: null,
		reporterMember: null,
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
		reporterId: "523456789012345678",
		reporterMember: {
			deaf: false,
			flags: 0 as GuildMemberFlags,
			joined_at: "2026-01-01T00:00:00.000Z",
			mute: false,
			roles: [],
			user: {
				avatar: null,
				discriminator: "0",
				global_name: "Helpful Member",
				id: "523456789012345678",
				username: "helpful",
			},
		},
	}),
	report("411", "Actioned", "griefer42", {
		action: "ban",
		caseId: 7,
		closedAt: "2026-10-14T13:00:00.000Z",
		moderatorId: "605162125027049472",
		moderatorMember: guildMember("605162125027049472", "redstar"),
	}),
	report("409", "Open", "adbot_x"),
];

const requestedStatuses: Array<string | undefined> = [];
const requestedSearches: Array<string | undefined> = [];
const requestedOffsets: Array<number> = [];
const requestedFilters: Array<{ kind?: string; targetId?: string }> = [];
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
			const params = Object.fromEntries(new URL(request.url).searchParams);
			requestedFilters.push({ kind: params["kind"], targetId: params["targetId"] });
			if (failReads) {
				throw errorResponse({ statusCode: 500, statusMessage: "Down" });
			}
			requestedOffsets.push(
				Number(Object.fromEntries(new URL(request.url).searchParams)["offset"] ?? 0),
			);
			const entries = REPORTS.filter(
				(entry) =>
					(!status || entry.status === status) &&
					(!params["targetId"] || entry.targetId === params["targetId"]) &&
					(!q || entry.targetTag.includes(q) || entry.reason.includes(q)),
			);
			return { entries, total: serverTotal ?? entries.length };
		}),
	),
);

type Mounted = Awaited<ReturnType<typeof mountSuspended>>;

/** Opens the filters panel, unless it is open already. */
async function openFilters(wrapper: Mounted) {
	const button = wrapper.get('button[aria-controls="reports-filters"]');
	if (button.attributes("aria-expanded") !== "true") {
		await button.trigger("click");
	}
}

/** Picks a value in one of the panel's selects: the status is the first, the kind the second. */
async function pick(wrapper: Mounted, which: "status" | "kind", value: string) {
	await openFilters(wrapper);
	const selects = wrapper.findAllComponents(ManaSelect);
	selects[which === "status" ? 0 : 1]!.vm.$emit("update:modelValue", value);
}

function pickStatus(wrapper: Mounted, value: string) {
	return pick(wrapper, "status", value);
}

// A queue left mounted would answer the next test's reads from its own.
enableAutoUnmount(afterEach);

// Accessibility audits for GuildReportsQueue live in test/nuxt/a11y.spec.ts.
describe("GuildReportsQueue", () => {
	beforeEach(() => {
		requestedStatuses.length = 0;
		requestedSearches.length = 0;
		requestedOffsets.length = 0;
		requestedFilters.length = 0;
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
		const wrapper = await mountSuspended(GuildReportsQueue);

		await vi.waitFor(() => expect(wrapper.text()).toContain("Could not load the reports."));
		expect(wrapper.find(".logs-empty").exists()).toBe(false);

		failReads = false;
		const retry = wrapper.findAll("button").find((button) => button.text() === "Try again");
		await retry!.trigger("click");
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(2));
	});

	it("reaches the older reports a page at a time", async () => {
		serverTotal = 60;
		const wrapper = await mountSuspended(GuildReportsQueue);
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr").length).toBeGreaterThan(0));

		const next = () => wrapper.find('nav button[data-slot="next"]');
		await vi.waitFor(() => expect(next().exists()).toBe(true));
		await next().trigger("click");

		await vi.waitFor(() => expect(requestedOffsets).toContain(10));
	});

	// Reports closed in Discord meanwhile: the page shown no longer exists.
	it("goes back to the last page when a refresh leaves fewer pages", async () => {
		serverTotal = 60;
		const wrapper = await mountSuspended(GuildReportsQueue);
		const next = () => wrapper.find('nav button[data-slot="next"]');
		await vi.waitFor(() => expect(next().exists()).toBe(true));
		await next().trigger("click");
		await vi.waitFor(() => expect(requestedOffsets).toContain(10));

		serverTotal = 10;
		requestedOffsets.length = 0;
		const refreshButton = () => wrapper.get('button[aria-label="Refresh reports"]');
		await vi.waitFor(() => expect(refreshButton().attributes("disabled")).toBeUndefined());
		await refreshButton().trigger("click");
		await vi.waitFor(() => expect(requestedOffsets.at(-1)).toBe(0));
	});

	it("opens on the open reports, newest first", async () => {
		const wrapper = await mountSuspended(GuildReportsQueue);

		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(2));
		const rows = wrapper.findAll("tbody tr").map((row) => row.text());
		expect(rows[0]).toContain("412");
		expect(rows[0]).toContain("@loud-user");
		expect(rows[1]).toContain("@adbot_x");
		// The open reports are a filter like any other, shown as a chip that removes it.
		expect(wrapper.find('button[aria-label="Remove filter Open"]').exists()).toBe(true);
		expect(requestedStatuses).toContain("Open");
	});

	it("shows every report under All and asks for no status", async () => {
		const wrapper = await mountSuspended(GuildReportsQueue);

		await pickStatus(wrapper, "all");

		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(3));
		expect(wrapper.text()).toContain("Actioned");
		expect(requestedStatuses).toContain(undefined);
	});

	it("says when no report has the status picked", async () => {
		const wrapper = await mountSuspended(GuildReportsQueue);

		await pickStatus(wrapper, "Dismissed");

		await vi.waitFor(() => expect(wrapper.text()).toContain("Nothing in this bucket"));
		expect(wrapper.find("table").exists()).toBe(false);
	});

	it("asks the server for what is typed in the search, and says when nothing matches", async () => {
		const wrapper = await mountSuspended(GuildReportsQueue);
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(2));

		await wrapper.get('input[type="search"]').setValue("adbot");
		await vi.waitFor(() => expect(requestedSearches).toContain("adbot"));
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(1));
		expect(wrapper.text()).toContain("@adbot_x");

		await wrapper.get('input[type="search"]').setValue("nobody");
		await vi.waitFor(() => expect(wrapper.text()).toContain("No report found"));
		expect(wrapper.find("table").exists()).toBe(false);
	});

	it("asks for the reports of a kind, and of a member once the whole ID is typed", async () => {
		const wrapper = await mountSuspended(GuildReportsQueue);
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr").length).toBeGreaterThan(0));

		await pick(wrapper, "kind", "message");
		await vi.waitFor(() => expect(requestedFilters.at(-1)).toMatchObject({ kind: "message" }));

		const memberField = wrapper.get("#reports-filters input:not([role])");
		await memberField.setValue("4237");
		expect(wrapper.text()).toContain("Enter a Discord ID");
		await memberField.setValue("423739532454658061");
		await vi.waitFor(() =>
			expect(requestedFilters.at(-1)).toMatchObject({
				kind: "message",
				targetId: "423739532454658061",
			}),
		);
		expect(requestedFilters.some((filters) => filters.targetId === "4237")).toBe(false);
	});

	it("drops a filter when its chip is removed", async () => {
		const wrapper = await mountSuspended(GuildReportsQueue);
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr").length).toBeGreaterThan(0));
		await pick(wrapper, "kind", "member");
		await vi.waitFor(() => expect(requestedFilters.at(-1)).toMatchObject({ kind: "member" }));

		await wrapper.get('button[aria-label="Remove filter A member"]').trigger("click");
		await vi.waitFor(() => expect(requestedFilters.at(-1)?.kind).toBeUndefined());
	});

	function sidePanel() {
		return document.body.querySelector('[role="dialog"]');
	}

	function buttonIn(panel: Element | null, text: string) {
		return Array.from(panel?.querySelectorAll("button") ?? []).find(
			(button) => button.textContent?.trim() === text,
		);
	}

	it("opens a report in a side panel, with its message and the buttons that close it", async () => {
		const wrapper = await mountSuspended(GuildReportsQueue, { attachTo: document.body });
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(2));

		const open = wrapper.get('button[aria-label="Open report 412"]');
		expect(open.attributes("aria-haspopup")).toBe("dialog");
		await open.trigger("click");

		await vi.waitFor(() => {
			const panel = sidePanel();
			expect(panel?.textContent).toContain("Report #412");
			expect(panel?.textContent).toContain("buy followers here");
			expect(panel?.textContent).toContain("1 attachment");
			expect(panel?.textContent).toContain("Helpful Member");
			expect(panel?.textContent).toContain("523456789012345678");
			expect(buttonIn(panel, "Take action")).toBeDefined();
			expect(buttonIn(panel, "Dismiss")).toBeDefined();
		});
		const link = sidePanel()?.querySelector<HTMLAnchorElement>('a[target="_blank"]');
		expect(link?.getAttribute("href")).toBe(
			`https://discord.com/channels/${GUILD_ID}/323456789012345678/423456789012345678`,
		);
		expect(link?.getAttribute("rel")).toContain("noopener");

		wrapper.unmount();
	});

	// The panel is opened by code, so it gives focus back to the number that opened it.
	it("gives focus back to the report number when a panel opened from its row closes", async () => {
		const wrapper = await mountSuspended(GuildReportsQueue, { attachTo: document.body });
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(2));
		const open = wrapper.get<HTMLButtonElement>('button[aria-label="Open report 412"]');
		// A click on the reason, not on the number: the row clicks the number for it.
		await wrapper.findAll("tbody tr")[0]!.findAll("td")[2]!.trigger("click");
		await vi.waitFor(() => expect(sidePanel()?.textContent).toContain("Report #412"));

		document.activeElement?.dispatchEvent(
			new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }),
		);

		await vi.waitFor(() => expect(sidePanel()).toBeNull());
		await vi.waitFor(() => expect(document.activeElement).toBe(open.element));

		wrapper.unmount();
	});

	// One layer at a time: the review dialog takes the place of the panel.
	it("opens the review dialog from the side panel", async () => {
		const wrapper = await mountSuspended(GuildReportsQueue, { attachTo: document.body });
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(2));
		await wrapper.get('button[aria-label="Open report 412"]').trigger("click");
		await vi.waitFor(() => expect(buttonIn(sidePanel(), "Dismiss")).toBeDefined());

		buttonIn(sidePanel(), "Dismiss")!.click();

		await vi.waitFor(() => {
			const dialogs = Array.from(document.body.querySelectorAll('[role="dialog"]'));
			expect(
				dialogs.some((dialog) => dialog.textContent?.includes("Dismiss report 412")),
			).toBe(true);
			expect(dialogs.some((dialog) => dialog.textContent?.includes("Report #412"))).toBe(
				false,
			);
		});

		wrapper.unmount();
	});

	// The bot files the tag with its "@"; an older report has a "#1234" tag.
	it("shows one @ before a name, however the bot filed the tag", async () => {
		REPORTS.push(report("408", "Open", "@already-tagged"));
		const wrapper = await mountSuspended(GuildReportsQueue);
		await vi.waitFor(() => expect(wrapper.text()).toContain("@already-tagged"));
		expect(wrapper.text()).not.toContain("@@");
		REPORTS.pop();
	});

	it("shows who closed a report, in the panel and in the row", async () => {
		const wrapper = await mountSuspended(GuildReportsQueue, { attachTo: document.body });
		await pickStatus(wrapper, "all");
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(3));
		expect(wrapper.findAll("tbody tr")[1]!.text()).toContain("redstar");

		await wrapper.get('button[aria-label="Open report 411"]').trigger("click");
		await vi.waitFor(() => expect(sidePanel()?.textContent).toContain("Closed by"));
		expect(sidePanel()?.textContent).toContain("redstar");

		wrapper.unmount();
	});

	it("lists the other reports about the same member from the panel", async () => {
		const wrapper = await mountSuspended(GuildReportsQueue, { attachTo: document.body });
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(2));
		await wrapper.get('button[aria-label="Open report 412"]').trigger("click");

		const link = () => buttonIn(sidePanel(), "2 other reports about this member");
		await vi.waitFor(() => expect(link()).toBeDefined());
		link()!.click();

		await vi.waitFor(() =>
			expect(requestedFilters.at(-1)).toMatchObject({ targetId: "223456789012345678" }),
		);
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(3));

		wrapper.unmount();
	});

	it("tells the case an actioned report opened, and links it", async () => {
		const wrapper = await mountSuspended(GuildReportsQueue, { attachTo: document.body });
		await pickStatus(wrapper, "all");
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(3));

		await wrapper.get('button[aria-label="Open report 411"]').trigger("click");

		await vi.waitFor(() => {
			const panel = sidePanel();
			expect(panel?.textContent).toContain("Actioned with ban, case #7");
			expect(panel?.querySelector(`a[href="/guilds/${GUILD_ID}/cases/7"]`)).not.toBeNull();
			// A closed report has nothing left to do.
			expect(buttonIn(panel, "Take action")).toBeUndefined();
		});

		wrapper.unmount();
	});

	it("says a report was filed anonymously instead of naming the reporter", async () => {
		const wrapper = await mountSuspended(GuildReportsQueue, { attachTo: document.body });
		await vi.waitFor(() => expect(wrapper.findAll("tbody tr")).toHaveLength(2));

		await wrapper.get('button[aria-label="Open report 409"]').trigger("click");

		await vi.waitFor(() => {
			const panel = sidePanel();
			expect(panel?.textContent).toContain("filed this report anonymously");
			expect(panel?.textContent).not.toContain("Helpful Member");
		});

		wrapper.unmount();
	});
});

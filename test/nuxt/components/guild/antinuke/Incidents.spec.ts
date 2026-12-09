import type { AntiNukeIncidentPage, AntiNukeIncidentView } from "#shared/utils/anti-nuke";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Incidents from "~/components/guild/antinuke/Incidents.vue";
import { errorResponse, jsonResolver, server } from "~~/test/nuxt/msw";

const GUILD_ID = "123456789012345678";
const EXECUTOR = "200000000000000001";
const RESOLVER = "200000000000000002";

// What an attacker names a channel: markup, to be shown as the text it is.
const HOSTILE = '<img src=x onerror="window.__pwned = true"> **bold** [link](https://example.com)';

function incident(overrides: Partial<AntiNukeIncidentView> = {}): AntiNukeIncidentView {
	return {
		actionCount: 60,
		caseId: null,
		category: "Channels",
		createdAt: "2026-12-04T10:00:00.000Z",
		detail: null,
		entries: [
			{ action: 12, at: 1_796_000_000_000, id: "e1", targetId: null, targetName: HOSTILE },
			{
				action: 22,
				at: 1_796_000_001_000,
				id: "e2",
				targetId: "300000000000000001",
				targetName: null,
			},
			{ action: 9999, at: 1_796_000_002_000, id: "e3", targetId: null, targetName: null },
		],
		executorId: EXECUTOR,
		id: "10",
		outcome: "Punished",
		punishment: "Ban",
		resolution: null,
		resolvedAt: null,
		resolvedBy: null,
		takenRoles: [],
		...overrides,
	};
}

function serve(page: Partial<AntiNukeIncidentPage>) {
	server.use(
		http.get(`/api/guilds/${GUILD_ID}/antinuke/incidents`, () =>
			HttpResponse.json({
				incidents: [],
				members: {
					[EXECUTOR]: { avatarUrl: null, displayName: "Raider", id: EXECUTOR },
					[RESOLVER]: { avatarUrl: null, displayName: "Owner", id: RESOLVER },
				},
				nextBefore: null,
				...page,
			}),
		),
	);
}

// Accessibility audits for GuildAntinukeIncidents live in test/nuxt/a11y.spec.ts.
describe("GuildAntinukeIncidents", () => {
	beforeEach(() => {
		clearNuxtData();
		useActiveGuild().selectGuild(GUILD_ID);
	});

	it("says there are none, and where to read about the buttons", async () => {
		serve({});
		const wrapper = await mountSuspended(Incidents);

		await vi.waitFor(() => expect(wrapper.text()).toContain("No incidents yet"));
		expect(wrapper.text()).toContain("happen in Discord");
	});

	it("counts the actions of the incident, not the entries it lists", async () => {
		serve({ incidents: [incident({ actionCount: 400 })] });
		const wrapper = await mountSuspended(Incidents);

		await vi.waitFor(() => expect(wrapper.text()).toContain("Raider"));
		expect(wrapper.text()).toContain("400 actions counted");
		expect(wrapper.text()).toContain("Show 400 actions");
		expect(wrapper.text()).toContain("397 more actions are counted and not listed");
	});

	it("shows what the executor named as text, never as markup", async () => {
		serve({ incidents: [incident()] });
		const wrapper = await mountSuspended(Incidents);

		await vi.waitFor(() => expect(wrapper.text()).toContain("Raider"));
		expect(wrapper.text()).toContain(HOSTILE);
		expect(wrapper.find("img[src='x']").exists()).toBe(false);
		expect(wrapper.find("a[href='https://example.com']").exists()).toBe(false);
		expect(wrapper.html()).not.toContain("<strong>bold</strong>");
	});

	it("labels a deleted sound without mislabeling other audit actions", async () => {
		serve({
			incidents: [
				incident({
					entries: [
						{
							action: 132,
							at: 1_796_000_000_000,
							id: "sound",
							targetId: null,
							targetName: null,
						},
						{
							action: 133,
							at: 1_796_000_001_000,
							id: "other",
							targetId: null,
							targetName: null,
						},
					],
				}),
			],
		});
		const wrapper = await mountSuspended(Incidents);

		await vi.waitFor(() => expect(wrapper.text()).toContain("Sound deleted"));
		expect(wrapper.text()).toContain("Action 133");
	});

	it("names an action it does not know by its number", async () => {
		serve({ incidents: [incident()] });
		const wrapper = await mountSuspended(Incidents);

		await vi.waitFor(() => expect(wrapper.text()).toContain("Channel deleted"));
		expect(wrapper.text()).toContain("Action 9999");
	});

	it("shows who closed an incident and how", async () => {
		serve({
			incidents: [
				incident({
					id: "11",
					resolution: "RolesReturned",
					resolvedAt: "2026-12-04T11:00:00.000Z",
					resolvedBy: RESOLVER,
				}),
				incident({
					id: "12",
					resolution: "Dismissed",
					resolvedAt: "2026-12-04T11:00:00.000Z",
					resolvedBy: null,
				}),
				incident({ id: "13" }),
			],
		});
		const wrapper = await mountSuspended(Incidents);

		await vi.waitFor(() => expect(wrapper.text()).toContain("Roles returned by Owner"));
		expect(wrapper.text()).toContain("Dismissed");
		expect(wrapper.text()).toContain("Open");
	});

	it("names an executor who left by the ID the incident saved", async () => {
		serve({ incidents: [incident()], members: {} });
		const wrapper = await mountSuspended(Incidents);

		await vi.waitFor(() => expect(wrapper.text()).toContain(`Unknown member ${EXECUTOR}`));
	});

	it("says older incidents did not load, keeps the ones shown, and retries from the same page", async () => {
		const befores: unknown[] = [];
		let failing = true;
		server.use(
			http.get(
				`/api/guilds/${GUILD_ID}/antinuke/incidents`,
				jsonResolver((request) => {
					const { before } = Object.fromEntries(new URL(request.url).searchParams);
					if (before === undefined) {
						return {
							incidents: [incident({ id: "20" })],
							members: {
								[EXECUTOR]: {
									avatarUrl: null,
									displayName: "Raider",
									id: EXECUTOR,
								},
							},
							nextBefore: "20",
						};
					}
					befores.push(before);
					if (failing) throw errorResponse({ statusCode: 500 });
					return {
						incidents: [incident({ id: "19" })],
						members: {},
						nextBefore: null,
					};
				}),
			),
		);
		const wrapper = await mountSuspended(Incidents);
		await vi.waitFor(() => expect(wrapper.text()).toContain("Show more incidents"));

		await wrapper.find("button:not([aria-label])").trigger("click");
		await vi.waitFor(() =>
			expect(wrapper.find("[role='alert']").text()).toContain(
				"Couldn't load older incidents",
			),
		);
		expect(wrapper.findAll("li.an-row").length).toBe(1);

		failing = false;
		await wrapper
			.findAll("button")
			.find((button) => button.text() === "Try again")
			?.trigger("click");
		await vi.waitFor(() => expect(wrapper.findAll("li.an-row").length).toBe(2));
		// ofetch retries a failed GET once, so count the pages asked for, not the calls.
		expect(new Set(befores)).toEqual(new Set(["20"]));
		expect(wrapper.find("[role='alert']").exists()).toBe(false);
	});

	it("has no button that returns the roles or dismisses an incident", async () => {
		serve({ incidents: [incident()] });
		const wrapper = await mountSuspended(Incidents);

		await vi.waitFor(() => expect(wrapper.text()).toContain("Raider"));
		const labels = wrapper
			.findAll("button")
			.map((button) => button.text() + button.attributes("aria-label"));
		expect(labels.join(" ")).not.toMatch(/return|dismiss/i);
	});
});

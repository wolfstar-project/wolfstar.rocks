import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDashboardHandlers, dashboardGuildId } from "../../../app/storybook/mocks/dashboard";
import { getDefaultAutoModerationRule } from "../../../shared/utils/automod-rules";

const server = setupServer();
const base = `http://storybook.test/api/guilds/${dashboardGuildId}`;
const other = "http://storybook.test/api/guilds/123456789012345679";

async function json(path: string, method = "GET", body?: unknown) {
	const response = await fetch(path, {
		method,
		...(body === undefined
			? {}
			: {
					headers: { "content-type": "application/json" },
					body: JSON.stringify(body),
				}),
	});
	expect(response.status).toBeLessThan(400);
	return response.status === 204 ? null : response.json();
}

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => server.resetHandlers(...createDashboardHandlers()));
afterAll(() => server.close());

describe("dashboard preview APIs", () => {
	it.each([
		["verification/rules", { name: "Demo guard", defaultAvatar: true, hardAction: "Kick" }],
		["appeals/forms", { name: "Demo appeal" }],
	])("creates, edits and removes %s", async (slug, body) => {
		const created = await json(`${base}/${slug}`, "POST", body);
		expect(created).toMatchObject({ ...body, enabled: true });
		await json(`${base}/${slug}/${created.id}`, "PATCH", { enabled: false });
		const result = await json(`${base}/${slug}`);
		expect(slug === "verification/rules" ? result.rules : result).toEqual([
			expect.objectContaining({ ...body, enabled: false }),
		]);
		await json(`${base}/${slug}/${created.id}`, "DELETE");
		const empty = await json(`${base}/${slug}`);
		expect(slug === "verification/rules" ? empty.rules : empty).toEqual([]);
	});

	it("keeps reordered appeal forms in the requested order", async () => {
		const first = await json(`${base}/appeals/forms`, "POST", { name: "First" });
		const second = await json(`${base}/appeals/forms`, "POST", { name: "Second" });
		await json(`${base}/appeals/forms/order`, "PUT", { ids: [second.id, first.id] });
		expect(await json(`${base}/appeals/forms`)).toEqual([
			expect.objectContaining({ name: "Second", position: 0 }),
			expect.objectContaining({ name: "First", position: 1 }),
		]);
	});

	it("starts a new story with its original data", async () => {
		await json(`${base}/warn-thresholds/4`, "PUT", {
			action: "Kick",
			period: 0,
			duration: null,
		});
		server.resetHandlers(...createDashboardHandlers());
		expect(await json(`${base}/warn-thresholds`)).not.toContainEqual(
			expect.objectContaining({ count: 4 }),
		);
	});

	it("does not write an automatic channel owned by another server", async () => {
		const response = await fetch(`${other}/autodelete/200000000000000001`, {
			method: "PUT",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ delay: 0, allow: [], bots: false }),
		});
		expect(response.status).toBe(404);
		expect(await json(`${other}/autodelete`)).toEqual([]);
	});

	it("keeps command rule writes in settings and refuses a stale revision", async () => {
		const state = await json(`${base}/command-rules/ban`);
		const body = {
			...state.rule,
			enabled: false,
			onlyAllowed: false,
			revision: state.revision,
		};
		const saved = await json(`${base}/command-rules/ban`, "PUT", body);
		expect(saved).toMatchObject({ enabled: false, commandsDisabled: ["ban"] });
		expect(await json(`${base}/command-rules/ban`)).toMatchObject({ enabled: false });
		expect(await json(`${other}/command-rules/ban`)).toMatchObject({ enabled: true });
		const stale = await fetch(`${base}/command-rules/ban`, {
			method: "PUT",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
		});
		expect(stale.status).toBe(409);
	});

	it("adds, edits and removes a Twitch notification", async () => {
		const created = await json(`${base}/social/twitch`, "POST", {
			streamer: "preview",
			channelId: "200000000000000001",
			type: "StreamOnline",
			message: null,
		});
		const row = created.twitch[0];
		expect(row).toMatchObject({ streamerName: "preview", type: "StreamOnline" });
		const path = `${base}/social/twitch/${row.channelId}/${row.subscriptionId}`;
		await json(path, "PATCH", { channelId: row.channelId, message: "{title}" });
		expect(await json(`${base}/social`)).toMatchObject({
			twitch: [expect.objectContaining({ message: "{title}" })],
		});
		await json(path, "DELETE");
		expect(await json(`${base}/social`)).toMatchObject({ twitch: [] });
	});
	it.each([
		[
			"channels",
			expect.arrayContaining([expect.objectContaining({ name: "general", type: 0 })]),
		],
		[
			"members/search?query=preview",
			expect.arrayContaining([
				expect.objectContaining({ user: expect.objectContaining({ username: "preview" }) }),
			]),
		],
		[
			"warn-thresholds",
			expect.arrayContaining([expect.objectContaining({ count: 3, action: "Mute" })]),
		],
		["autodelete", []],
		["autopurge", []],
		["automessage", []],
		["automod/rules", []],
		["verification/rules", { rules: [] }],
		[
			"verification/members",
			{
				entries: [],
				nextCursor: null,
				counts: { Waiting: 0, Verified: 0, Kicked: 0, Banned: 0, Failed: 0, all: 0 },
				waiting: 0,
			},
		],
		["appeals/forms", []],
		[
			"appeals",
			{
				entries: [],
				total: 0,
				counts: { pending: 0, accepted: 0, denied: 0 },
				canReview: true,
			},
		],
		["logs/commands", { entries: [], total: 0 }],
		["experiments", { settings: [] }],
		["social", expect.objectContaining({ installed: true, enabled: true, subscriptions: [] })],
	])("loads %s without a backend", async (path, expected) => {
		expect(await json(`${base}/${path}`)).toEqual(expected);
	});

	it("loads the verification configuration", async () => {
		expect(await json(`${base}/verification`)).toMatchObject({
			revision: 0,
			stages: [],
			blockers: [],
			week: { passed: 0, failed: 0, waiting: 0 },
		});
	});

	it("persists warning thresholds per server and deletes them", async () => {
		const body = { action: "Mute", period: 3600, duration: 600 };
		expect(await json(`${base}/warn-thresholds/4`, "PUT", body)).toEqual({ count: 4, ...body });
		expect(await json(`${base}/warn-thresholds`)).toContainEqual({ count: 4, ...body });
		expect(await json(`${other}/warn-thresholds`)).not.toContainEqual({ count: 4, ...body });
		await json(`${base}/warn-thresholds/4`, "DELETE");
		expect(await json(`${base}/warn-thresholds`)).not.toContainEqual({ count: 4, ...body });
	});

	it.each([
		["autodelete", { delay: 60, allow: [], bots: false }],
		["autopurge", { interval: 600, filter: "any", value: null }],
		["automessage", { interval: 600, content: "Demo message", mentions: false }],
	])("saves and stops %s for a channel", async (slug, body) => {
		const path = `${base}/${slug}/200000000000000001`;
		expect(await json(path, "PUT", body)).toMatchObject({
			channelId: "200000000000000001",
			...body,
		});
		expect(await json(`${base}/${slug}`)).toHaveLength(1);
		expect(await json(`${other}/${slug}`)).toEqual([]);
		await json(path, "DELETE");
		expect(await json(`${base}/${slug}`)).toEqual([]);
	});

	it("creates, edits and removes an Auto Moderation rule", async () => {
		const created = await json(`${base}/automod/rules`, "POST", {
			...getDefaultAutoModerationRule("MessageSpam"),
			name: "Demo spam",
		});
		expect(created).toMatchObject({ name: "Demo spam", guildId: dashboardGuildId });
		const changed = await json(`${base}/automod/rules/${created.id}`, "PATCH", {
			enabled: false,
		});
		expect(changed).toMatchObject({ name: "Demo spam", enabled: false });
		await json(`${base}/automod/rules/${created.id}`, "DELETE");
		expect(await json(`${base}/automod/rules`)).toEqual([]);
	});

	it("loads command rules and Discord command permissions", async () => {
		expect(await json(`${base}/command-rules/ban`)).toMatchObject({
			enabled: true,
			rule: { command: "ban", allowedChannels: [] },
		});
		expect(await json(`${base}/command-permissions`)).toMatchObject({
			permissions: {},
			authorization: { scopeGranted: true, manageGuild: true, manageRoles: true },
		});
	});

	it.each([
		"",
		"?revision=",
		"?revision=%20",
		"?revision=0.5",
		"?revision=-1",
		"?revision=1000000000",
	])("refuses a verification deletion with an invalid revision: %s", async (query) => {
		const response = await fetch(`${base}/verification/stages/1${query}`, {
			method: "DELETE",
		});
		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({ data: { code: "invalid" } });
		expect(await json(`${base}/verification`)).toMatchObject({ revision: 0, stages: [] });
	});

	it("keeps verification stage writes, revisions and server state separate", async () => {
		const stage = {
			name: "Demo stage",
			enabled: true,
			audience: "Everyone",
			trigger: "Join",
			challenge: "Button",
			question: null,
			answers: [],
			maxAttempts: 3,
			timeLimit: 0,
			roleId: null,
			failureAction: "None",
			failureTimeout: null,
		};
		const created = await json(`${base}/verification/stages`, "POST", { revision: 0, stage });
		expect(created).toMatchObject({ revision: 1, stages: [expect.objectContaining(stage)] });
		const id = created.stages[0].id;
		await json(`${base}/verification/stages/${id}`, "PATCH", {
			revision: 1,
			stage: { enabled: false },
		});
		expect(await json(`${base}/verification`)).toMatchObject({
			revision: 2,
			stages: [expect.objectContaining({ enabled: false })],
		});
		expect(await json(`${other}/verification`)).toMatchObject({ revision: 0, stages: [] });
		const stale = await fetch(`${base}/verification/stages/${id}`, {
			method: "PATCH",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ revision: 0, stage: { enabled: true } }),
		});
		expect(stale.status).toBe(409);
		await json(`${base}/verification/stages/${id}?revision=2`, "DELETE");
		expect(await json(`${base}/verification`)).toMatchObject({ revision: 3, stages: [] });
	});

	it("adds, edits and removes a Social subscription", async () => {
		const body = {
			provider: "Rss",
			target: "https://wolfstar.rocks/blog/rss.xml",
			channelId: "200000000000000001",
			message: null,
		};
		const created = await json(`${base}/social/subscriptions`, "POST", body);
		const row = created.subscriptions[0];
		expect(row).toMatchObject(body);
		expect(await json(`${other}/social`)).toMatchObject({ subscriptions: [] });
		await json(`${base}/social/subscriptions/${row.channelId}/${row.sourceId}`, "PATCH", {
			channelId: row.channelId,
			message: "{title}",
		});
		expect(await json(`${base}/social`)).toMatchObject({
			subscriptions: [expect.objectContaining({ message: "{title}" })],
		});
		await json(`${base}/social/subscriptions/${row.channelId}/${row.sourceId}`, "DELETE");
		expect(await json(`${base}/social`)).toMatchObject({ subscriptions: [] });
	});
});

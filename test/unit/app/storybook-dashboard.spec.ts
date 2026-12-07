import { getResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { createDashboardHandlers, dashboardGuildId } from "~/storybook/mocks/dashboard";

const preview = "https://storybook.example.test";
let handlers: ReturnType<typeof createDashboardHandlers>;

async function request(path: string, method = "GET", data?: object) {
	const req = new Request(new URL(path, preview), {
		method,
		...(data === undefined
			? {}
			: {
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(data),
				}),
	});
	const response = await getResponse(handlers, req);
	if (!response) throw new Error(`No Storybook handler matched ${method} ${path}`);
	return response;
}

beforeEach(() => {
	handlers = createDashboardHandlers();
});

describe("Storybook dashboard fixture", () => {
	it("lists selectable guilds and returns the active guild by id", async () => {
		const guildList = await request("/api/users");
		expect(guildList.ok).toBe(true);
		const account = await guildList.json();
		expect(account.transformedGuilds).toEqual([
			expect.objectContaining({ id: dashboardGuildId, name: "WolfStar Dev" }),
			expect.objectContaining({ name: "Staryl Dev" }),
		]);

		const active = await request(`/api/guilds/${dashboardGuildId}`);
		expect(active.ok).toBe(true);
		expect(await active.json()).toMatchObject({
			id: dashboardGuildId,
			channels: [
				expect.objectContaining({ name: "general" }),
				expect.objectContaining({ name: "moderation" }),
			],
		});
		expect((await request("/api/guilds/unknown")).status).toBe(404);
	});

	it("preserves modified settings within one story without leaking into the next", async () => {
		const path = `/api/guilds/${dashboardGuildId}/settings`;
		expect(await (await request(path)).json()).toMatchObject({ language: "en-US" });
		const update = await request(path, "PATCH", { data: [["language", "it-IT"]] });
		expect(update.ok).toBe(true);
		expect(await update.json()).toMatchObject({ id: dashboardGuildId, language: "it-IT" });
		expect(await (await request(path)).json()).toMatchObject({ language: "it-IT" });

		handlers = createDashboardHandlers();
		expect(await (await request(path)).json()).toMatchObject({ language: "en-US" });
		expect((await request("/api/guilds/unknown/settings")).status).toBe(404);
		expect((await request("/api/guilds/unknown/settings", "PATCH", { data: [] })).status).toBe(
			404,
		);
	});

	it("simulates sign-out without affecting another story's session", async () => {
		const path = "/api/auth/get-session";
		expect(await (await request(path)).json()).toMatchObject({
			user: { name: "Preview Moderator" },
		});
		expect((await request("/api/auth/sign-out", "POST")).ok).toBe(true);
		expect(await (await request(path)).json()).toBeNull();
		expect((await request("/api/storybook/session", "POST")).ok).toBe(true);
		expect(await (await request(path)).json()).toMatchObject({
			user: { name: "Preview Moderator" },
		});

		expect((await request("/api/auth/sign-out", "POST")).ok).toBe(true);
		handlers = createDashboardHandlers();
		expect(await (await request(path)).json()).toMatchObject({
			user: { name: "Preview Moderator" },
		});
	});

	it("updates only valid report preferences", async () => {
		const path = "/api/users/settings";
		expect(await (await request(path)).json()).toEqual({ report: true });
		expect(await (await request(path, "PATCH", { report: false })).json()).toEqual({
			report: false,
		});
		expect(await (await request(path, "PATCH", { report: "yes" })).json()).toEqual({
			report: false,
		});
		expect(await (await request(path)).json()).toEqual({ report: false });
	});
});

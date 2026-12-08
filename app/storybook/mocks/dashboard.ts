import type { GuildData } from "#server/database";
import { http, HttpResponse } from "msw/http";
import { createMockGuildData } from "~~/test/mocks/guildData";
import { createDashboardOnboardingHandlers } from "./dashboard-onboarding";
import {
	createDashboardAutoChannelHandlers,
	createDashboardDirectory,
	createDashboardDirectoryHandlers,
	createDashboardThresholdHandlers,
} from "./dashboard-resources";
import { createDashboardCommandHandlers, createDashboardRuleHandlers } from "./dashboard-rules";
import { createDashboardSocialHandlers } from "./dashboard-social";
import { mockGuild, mockUser } from "./fixtures";

export const dashboardGuildId = mockGuild.id;

const previewUser = { ...mockUser, username: "preview", globalName: "Preview Moderator" };
const guilds = [
	{
		...mockGuild,
		name: "WolfStar Dev",
		ownerId: previewUser.id,
	},
	{
		...mockGuild,
		id: "123456789012345679",
		name: "Staryl Dev",
		acronym: "SD",
		ownerId: previewUser.id,
	},
].map((guild, index) => Object.assign(guild, createDashboardDirectory(guild.id, index)));

export function createDashboardHandlers() {
	let signedIn = true;
	let report = true;
	const settings = new Map(
		guilds.map(({ id }) => [id, createMockGuildData(id, { language: "en-US" })]),
	);

	return [
		...createDashboardDirectoryHandlers(guilds),
		...createDashboardThresholdHandlers(guilds.map(({ id }) => id)),
		...createDashboardAutoChannelHandlers(guilds),
		...createDashboardRuleHandlers(guilds.map(({ id }) => id)),
		...createDashboardOnboardingHandlers(guilds.map(({ id }) => id)),
		...createDashboardCommandHandlers(settings),
		...createDashboardSocialHandlers(guilds.map(({ id }) => id)),
		http.get("*/api/auth/get-session", () =>
			HttpResponse.json(
				signedIn
					? {
							user: {
								id: previewUser.id,
								name: previewUser.globalName,
								email: "preview@example.test",
								image: "/avatars/wolfstar.png",
								emailVerified: true,
								createdAt: "2026-01-01T00:00:00.000Z",
								updatedAt: "2026-01-01T00:00:00.000Z",
							},
							session: {
								id: "storybook-session",
								userId: previewUser.id,
								token: "storybook-only",
								expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
								createdAt: "2026-01-01T00:00:00.000Z",
								updatedAt: "2026-01-01T00:00:00.000Z",
							},
						}
					: null,
			),
		),
		http.post("*/api/auth/sign-out", () => {
			signedIn = false;
			return HttpResponse.json({ success: true });
		}),
		http.post("*/api/storybook/session", () => {
			signedIn = true;
			return HttpResponse.json({ success: true });
		}),
		http.get("*/api/users/settings", () => HttpResponse.json({ report })),
		http.patch("*/api/users/settings", async ({ request }) => {
			const data = (await request.json()) as { report?: boolean };
			if (typeof data.report === "boolean") report = data.report;
			return HttpResponse.json({ report });
		}),
		http.get("*/api/users", () =>
			HttpResponse.json({
				user: { ...previewUser, global_name: previewUser.globalName },
				guilds,
				transformedGuilds: guilds,
				connections: [],
			}),
		),
		http.get("*/api/guilds/:guildId", ({ params }) => {
			const guild = guilds.find(({ id }) => id === params.guildId);
			return guild ? HttpResponse.json(guild) : new HttpResponse(null, { status: 404 });
		}),
		http.get("*/api/guilds/:guildId/settings", ({ params }) => {
			const guildSettings = settings.get(String(params.guildId));
			return guildSettings
				? HttpResponse.text(JSON.stringify(guildSettings))
				: new HttpResponse(null, { status: 404 });
		}),
		http.patch("*/api/guilds/:guildId/settings", async ({ params, request }) => {
			const id = String(params.guildId);
			const previous = settings.get(id);
			if (!previous) return new HttpResponse(null, { status: 404 });

			const { data } = (await request.json()) as { data: [string, unknown][] };
			const next: GuildData = { ...previous, ...Object.fromEntries(data), id };
			settings.set(id, next);
			return HttpResponse.text(JSON.stringify(next));
		}),
		http.get("*/api/guilds/:guildId/logs", () => HttpResponse.json({ entries: [], total: 0 })),
		http.get("*/api/guilds/:guildId/logs/moderation", () =>
			HttpResponse.json({ entries: [], total: 0 }),
		),
		http.get("*/api/guilds/:guildId/reports", () =>
			HttpResponse.json({ entries: [], total: 0 }),
		),
		// Chromatic and standalone Storybook serve the asset, but do not run Nitro's image proxy.
		http.get(/\/_ipx\/[^/]+\/avatars\/wolfstar\.png$/, ({ request }) =>
			fetch(new URL("/avatars/wolfstar.png", request.url)),
		),
		http.get("*/api/announcements/wolfstar", () => HttpResponse.json([])),
	];
}

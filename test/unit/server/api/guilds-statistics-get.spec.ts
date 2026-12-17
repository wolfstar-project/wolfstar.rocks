import type { GuildStatistics } from "#shared/utils/statistics";
import type { H3Event } from "h3";
import { ValiError } from "valibot";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { state, mockRead, mockGetGuild, mockCanManage, mockGetCurrentMember, mockAudit } =
	vi.hoisted(() => {
		// `seconds` is an auto import of the route, so it is read from the globals.
		Object.assign(globalThis, { seconds: (value: number) => value * 1000 });
		return {
			state: { query: {} as Record<string, string>, search: "" },
			mockRead: vi.fn(),
			mockGetGuild: vi.fn(),
			mockCanManage: vi.fn(),
			mockGetCurrentMember: vi.fn(),
			mockAudit: vi.fn(),
		};
	});

vi.mock("#server/utils/wrappedEventHandler", () => ({
	defineWrappedCachedResponseHandler: (fn: unknown, options: unknown) =>
		Object.assign(fn as object, { options }),
}));
vi.mock("#server/utils/shared", () => ({ getGuildParam: () => "123456789012345678" }));
vi.mock("#server/utils/discord/index", () => ({
	canManage: mockCanManage,
	getCurrentMember: mockGetCurrentMember,
	getGuild: mockGetGuild,
}));
vi.mock("#server/utils/statistics", () => ({ readGuildStatistics: mockRead }));
vi.mock("#server/database/prisma", () => ({ db: { name: "db" } }));
vi.mock("nuxt/server", () => ({
	getRequestURL: () => new URL(`https://wolfstar.rocks/api${state.search}`),
	getValidatedQuery: async <T>(_event: H3Event, validate: (query: Record<string, string>) => T) =>
		validate(state.query),
}));
vi.mock(import("evlog"), async (importOriginal) => {
	const log = { audit: mockAudit, error: vi.fn(), set: vi.fn() };
	return {
		...(await importOriginal()),
		createError: (options: { message: string }) =>
			Object.assign(new Error(options.message), options),
		useLogger: () => log,
		withAuditMethods: () => log,
	};
});
vi.mock("nitro", () => ({ defineRouteMeta: vi.fn() }));

import handler from "#server/api/guilds/[guild]/statistics.get";

type Handler = ((event: H3Event) => Promise<GuildStatistics>) & {
	options: {
		auth: boolean;
		authorize: (event: H3Event) => Promise<void>;
		getKey: (event: H3Event) => string;
	};
};
const route = handler as Handler;
const event = {} as H3Event;

describe("GET /api/guilds/:guild/statistics", () => {
	beforeEach(() => {
		state.query = { days: "30", timeZone: "Europe/Rome" };
		state.search = "?days=30&timeZone=Europe%2FRome";
		mockRead.mockReset().mockResolvedValue({ days: [] });
		mockGetGuild.mockResolvedValue({ id: "123456789012345678", owner_id: "1" });
		mockGetCurrentMember.mockResolvedValue({ roles: [], user: { id: "2", username: "mod" } });
		mockCanManage.mockReset().mockResolvedValue(undefined);
		mockAudit.mockReset();
	});

	it("counts the window asked for, on the days of the zone asked for", async () => {
		await expect(route(event)).resolves.toStrictEqual({ days: [] });
		expect(mockRead).toHaveBeenCalledWith(
			{ name: "db" },
			expect.objectContaining({
				days: 30,
				guildId: "123456789012345678",
				timeZone: "Europe/Rome",
			}),
		);
	});

	it.each([
		["a window it does not offer", { days: "14", timeZone: "Europe/Rome" }],
		["a zone that is not one", { days: "7", timeZone: "Europe/Atlantis" }],
		["no zone", { days: "7" }],
	])("refuses %s before it reads anything", async (_name, query) => {
		state.query = query;
		await expect(route(event)).rejects.toBeInstanceOf(ValiError);
		expect(mockRead).not.toHaveBeenCalled();
	});

	it("keeps one cached answer for each server and query", () => {
		expect(route.options.getKey(event)).toBe(
			"guild:123456789012345678:statistics?days=30&timeZone=Europe%2FRome",
		);
	});

	it("lets a member who manages the server through, on a cache hit too", async () => {
		expect(route.options.auth).toBe(true);
		await expect(route.options.authorize(event)).resolves.toBeUndefined();
	});

	it("refuses a member who cannot manage the server, and records it", async () => {
		mockCanManage.mockRejectedValue(
			Object.assign(new Error("Forbidden"), { status: 403, statusCode: 403 }),
		);

		await expect(route.options.authorize(event)).rejects.toMatchObject({ status: 403 });
		expect(mockAudit).toHaveBeenCalledWith(
			expect.objectContaining({
				outcome: "denied",
				reason: "Insufficient permissions to read the statistics",
			}),
		);
	});
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// All Nuxt server auto-import globals that discord.ts uses at module-init time
// (defineCachedFunction / hours) must be present before the module is evaluated.
// vi.hoisted() runs before any static import is resolved.
const { mockGetChannels, mockGuildsGet, mockBotGuilds, mockMembersGet, mockSettings, guildCache } =
	vi.hoisted(() => {
		const mockGetChannels = vi.fn();
		const mockGuildsGet = vi.fn();
		const mockBotGuilds = vi.fn();
		const mockMembersGet = vi.fn().mockRejectedValue(new Error("no member"));
		const mockSettings = vi
			.fn()
			.mockResolvedValue({ rolesAdmin: [], permissionsUsers: [], permissionsRoles: [] });
		const guildCache = new Map<string, unknown>();

		(globalThis as Record<string, unknown>).defineCachedFunction = (
			fn: (...args: unknown[]) => unknown,
			opts?: {
				getKey?: (...args: unknown[]) => string;
				validate?: (entry: { value: unknown }) => boolean;
			},
		) => {
			return async (...args: unknown[]) => {
				const key = opts?.getKey?.(...args) ?? String(args[0]);
				if (guildCache.has(key)) {
					return guildCache.get(key);
				}
				const result = await fn(...args);
				if (opts?.validate === undefined || opts.validate({ value: result })) {
					guildCache.set(key, result);
				}
				return result;
			};
		};
		(globalThis as Record<string, unknown>).hours = (n: number) => n * 3600;
		(globalThis as Record<string, unknown>).useApi = () => ({
			guilds: {
				get: mockGuildsGet,
				getChannels: mockGetChannels,
				getMember: mockMembersGet,
			},
			users: {
				getCurrent: vi.fn(),
				getGuilds: mockBotGuilds,
				getGuildMember: vi.fn(),
			},
		});
		(globalThis as Record<string, unknown>).instrumentDiscordApiCall = (
			_name: string,
			fn: () => unknown,
		) => fn();
		(globalThis as Record<string, unknown>).instrumentBotApiCall = (
			_name: string,
			fn: () => unknown,
		) => fn();
		(globalThis as Record<string, unknown>).getUserSession = vi.fn();
		(globalThis as Record<string, unknown>).$fetch = vi.fn();
		(globalThis as Record<string, unknown>).useRuntimeConfig = () => ({
			public: { apiBaseUrl: "" },
		});
		(globalThis as Record<string, unknown>).errors = {
			unauthorized: () => Object.assign(new Error("Unauthorized"), { status: 401 }),
		};
		(globalThis as Record<string, unknown>).flattenGuild = (
			guild: Record<string, unknown>,
		) => ({
			...guild,
			acronym: "TG",
			emojis: [],
			roles: [],
		});
		(globalThis as Record<string, unknown>).guildNameToAcronym = (name: string) =>
			name.slice(0, 2).toUpperCase();
		(globalThis as Record<string, unknown>).logger = {
			warn: vi.fn(),
			info: vi.fn(),
			error: vi.fn(),
			debug: vi.fn(),
		};

		return {
			mockGetChannels,
			mockGuildsGet,
			mockBotGuilds,
			mockMembersGet,
			mockSettings,
			guildCache,
		};
	});

vi.mock("@sentry/nuxt", () => ({
	metrics: { count: vi.fn() },
	startSpan: vi.fn(),
}));

vi.mock("#server/database", () => ({
	readSettings: mockSettings,
	readSettingsPermissionNodes: vi.fn().mockReturnValue({
		run: vi.fn().mockResolvedValue(null),
	}),
}));

// Every test probes the same guild with its own mocks; the probe memo has its
// own spec (`cache.spec.ts`), so here each probe reaches Discord.
vi.mock("#server/utils/discord/cache", async (importOriginal) => ({
	...(await importOriginal<typeof import("#server/utils/discord/cache")>()),
	removePersistedGuild: vi.fn().mockResolvedValue(undefined),
	rememberGuildProbe: (_guildId: string, run: () => Promise<unknown>) => run(),
}));

import type { RESTAPIPartialCurrentUserGuild } from "discord-api-types/v10";
import { transformGuild, transformOauthGuildsAndUser } from "#server/utils/discord";
import { forgetBotGuildList } from "#server/utils/discord/bot-guilds";
import { invalidateGuildCache } from "#server/utils/discord/cache";

const userId = "user-123";
/** The request keeps nothing alive in these tests. */
const keepAlive = () => {};

// oauthGuild.owner: true ensures getManageable short-circuits to true
// without calling manage/getMember/readSettings — isolating includeChannels behaviour.
const oauthGuild: RESTAPIPartialCurrentUserGuild = {
	id: "guild-456",
	name: "Test Guild",
	icon: null,
	owner: true,
	permissions: "8",
	features: [],
};

const mockApiGuild = {
	id: "guild-456",
	name: "Test Guild",
	owner_id: "owner-789",
	roles: [],
	channels: [],
	emojis: [],
	features: [],
	icon: null,
};

describe("transformGuild", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		guildCache.clear();
	});

	it("does not call getGuildChannels and returns channels:[] when includeChannels is false", async () => {
		mockGuildsGet.mockResolvedValue(mockApiGuild);

		const result = await transformGuild(userId, oauthGuild, { includeChannels: false });

		expect(mockGetChannels).not.toHaveBeenCalled();
		expect(result.channels).toEqual([]);
	});

	it("calls getGuildChannels exactly once when includeChannels is true", async () => {
		mockGuildsGet.mockResolvedValue(mockApiGuild);
		mockGetChannels.mockResolvedValue([{ id: "chan-1", name: "general" }]);

		const result = await transformGuild(userId, oauthGuild, { includeChannels: true });

		expect(mockGetChannels).toHaveBeenCalledOnce();
		expect(mockGetChannels).toHaveBeenCalledWith(oauthGuild.id);
		expect(Array.isArray(result.channels)).toBe(true);
	});

	it("calls getGuildChannels exactly once when options are omitted", async () => {
		mockGuildsGet.mockResolvedValue(mockApiGuild);
		mockGetChannels.mockResolvedValue([]);

		await transformGuild(userId, oauthGuild);

		expect(mockGetChannels).toHaveBeenCalledOnce();
	});

	it("response shape always includes manageable, permissions, wolfstarIsIn, and channels", async () => {
		mockGuildsGet.mockResolvedValue(mockApiGuild);
		mockGetChannels.mockResolvedValue([]);

		const result = await transformGuild(userId, oauthGuild);

		expect(result).toHaveProperty("manageable");
		expect(result).toHaveProperty("permissions");
		expect(result).toHaveProperty("wolfstarIsIn");
		expect(result).toHaveProperty("channels");
	});

	it("returns channels:[] and wolfstarIsIn:false when guild is not in bot", async () => {
		mockGuildsGet.mockRejectedValue(Object.assign(new Error("Not found"), { status: 404 }));

		const result = await transformGuild(userId, oauthGuild, { includeChannels: false });

		expect(result.wolfstarIsIn).toBe(false);
		expect(result.manageable).toBe(true);
		expect(result.channels).toEqual([]);
		expect(mockGetChannels).not.toHaveBeenCalled();
	});

	it("falls back to cached guild when live probe fails with a non-404 error", async () => {
		guildCache.set(`guild:${oauthGuild.id}`, mockApiGuild);
		mockGuildsGet.mockRejectedValue(
			Object.assign(new Error("Service unavailable"), { status: 503 }),
		);

		const result = await transformGuild(userId, oauthGuild, { includeChannels: false });

		expect(result.wolfstarIsIn).toBe(true);
		expect(mockGuildsGet).toHaveBeenCalled();
	});
});

describe("the bot's membership probe on Cloudflare Workers", () => {
	const probeKey = "discord:guild-probe:guild-456";
	const stored = new Map<string, unknown>();

	beforeEach(() => {
		vi.clearAllMocks();
		guildCache.clear();
		stored.clear();
		vi.stubGlobal("navigator", { userAgent: "Cloudflare-Workers" });
		vi.stubGlobal("useStorage", () => ({
			getItem: async (key: string) => stored.get(key) ?? null,
			hasItem: async (key: string) => stored.has(key),
			setItem: async (key: string, value: unknown) => {
				stored.set(key, value);
			},
			removeItem: async (key: string) => {
				stored.delete(key);
			},
		}));
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("answers with the probe another isolate shared, without asking Discord", async () => {
		stored.set(probeKey, { at: Date.now() - 30_000, value: mockApiGuild });

		const result = await transformGuild(userId, oauthGuild, { includeChannels: false });

		expect(mockGuildsGet).not.toHaveBeenCalled();
		expect(result.wolfstarIsIn).toBe(true);
	});

	it("answers that the bot is absent from a shared probe", async () => {
		stored.set(probeKey, { at: Date.now(), value: null });

		const result = await transformGuild(userId, oauthGuild, { includeChannels: false });

		expect(mockGuildsGet).not.toHaveBeenCalled();
		expect(result.wolfstarIsIn).toBe(false);
	});

	it("answers that the bot is absent from a shared probe five minutes old", async () => {
		stored.set(probeKey, { at: Date.now() - 5 * 60_000, value: null });

		const result = await transformGuild(userId, oauthGuild, { includeChannels: false });

		expect(mockGuildsGet).not.toHaveBeenCalled();
		expect(result.wolfstarIsIn).toBe(false);
	});

	it("asks Discord once a shared probe that found the bot absent is ten minutes old", async () => {
		stored.set(probeKey, { at: Date.now() - 10 * 60_000 - 1_000, value: null });
		mockGuildsGet.mockResolvedValue(mockApiGuild);

		const result = await transformGuild(userId, oauthGuild, { includeChannels: false });

		expect(mockGuildsGet).toHaveBeenCalledOnce();
		expect(result.wolfstarIsIn).toBe(true);
	});

	it("asks Discord after an invalidation here older than a minute", async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		const before = Date.now() - 1_000;
		await invalidateGuildCache("guild-456");
		stored.set(probeKey, { at: before, value: null });
		vi.setSystemTime(Date.now() + 2 * 60_000);
		mockGuildsGet.mockResolvedValue(mockApiGuild);

		const result = await transformGuild(userId, oauthGuild, { includeChannels: false });
		vi.useRealTimers();

		expect(mockGuildsGet).toHaveBeenCalledOnce();
		expect(result.wolfstarIsIn).toBe(true);
	});

	it("asks Discord once the shared probe of a guild with the bot is older than its window, and shares the answer", async () => {
		stored.set(probeKey, { at: Date.now() - 61_000, value: mockApiGuild });
		mockGuildsGet.mockResolvedValue(mockApiGuild);

		const result = await transformGuild(userId, oauthGuild, { includeChannels: false });

		expect(mockGuildsGet).toHaveBeenCalledOnce();
		expect(result.wolfstarIsIn).toBe(true);
		await vi.waitFor(() => expect(stored.get(probeKey)).toMatchObject({ value: mockApiGuild }));
	});

	it("shares that the bot is absent when Discord answers 404", async () => {
		mockGuildsGet.mockRejectedValue(Object.assign(new Error("Unknown Guild"), { status: 404 }));

		const result = await transformGuild(userId, oauthGuild, { includeChannels: false });

		expect(result.wolfstarIsIn).toBe(false);
		await vi.waitFor(() => expect(stored.get(probeKey)).toMatchObject({ value: null }));
	});

	it("asks Discord again after the guild cache was invalidated here", async () => {
		stored.set(probeKey, { at: Date.now() - 1_000, value: null });
		await invalidateGuildCache("guild-456");
		stored.set(probeKey, { at: Date.now() - 1_000, value: null });
		mockGuildsGet.mockResolvedValue(mockApiGuild);

		const result = await transformGuild(userId, oauthGuild, { includeChannels: false });

		expect(mockGuildsGet).toHaveBeenCalledOnce();
		expect(result.wolfstarIsIn).toBe(true);
	});

	it("does not share an answer that a refresh overtook", async () => {
		let finish: (guild: unknown) => void = () => {};
		mockGuildsGet.mockReturnValue(
			new Promise((resolve) => {
				finish = resolve;
			}),
		);

		const stale = transformGuild(userId, oauthGuild, { includeChannels: false });
		await vi.waitFor(() => expect(mockGuildsGet).toHaveBeenCalledOnce());
		await new Promise((resolve) => setTimeout(resolve, 2));
		await invalidateGuildCache("guild-456");
		finish(mockApiGuild);
		await stale;

		expect(stored.has(probeKey)).toBe(false);
	});

	it("does not share that the bot is absent when Discord took a second to answer", async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		mockGuildsGet.mockImplementation(async () => {
			vi.setSystemTime(Date.now() + 1_000);
			throw Object.assign(new Error("Unknown Guild"), { status: 404 });
		});

		const result = await transformGuild(userId, oauthGuild, { includeChannels: false });
		vi.useRealTimers();

		expect(result.wolfstarIsIn).toBe(false);
		expect(stored.has(probeKey)).toBe(false);
	});

	it("shares nothing when Discord fails", async () => {
		mockGuildsGet.mockRejectedValue(Object.assign(new Error("Bad Gateway"), { status: 502 }));

		await transformGuild(userId, oauthGuild, { includeChannels: false });

		expect(stored.has(probeKey)).toBe(false);
	});
});

// Mock the explicit server imports at the same boundaries as the former globals.
vi.mock("nitro/kv", () => ({
	useKV: (...args: unknown[]) =>
		(Reflect.get(globalThis, "useStorage") as (...args: unknown[]) => unknown)(...args),
}));
vi.mock("nitro/cache", () => ({
	defineCachedFunction: (...args: unknown[]) =>
		(Reflect.get(globalThis, "defineCachedFunction") as (...args: unknown[]) => unknown)(
			...args,
		),
}));
vi.mock("#server/utils/shared", () => ({
	useApi: (...args: unknown[]) =>
		(Reflect.get(globalThis, "useApi") as (...args: unknown[]) => unknown)(...args),
}));
vi.mock("#server/utils/sentry/metrics", () => ({
	instrumentDiscordApiCall: (...args: unknown[]) =>
		(Reflect.get(globalThis, "instrumentDiscordApiCall") as (...args: unknown[]) => unknown)(
			...args,
		),
	instrumentBotApiCall: (...args: unknown[]) =>
		(Reflect.get(globalThis, "instrumentBotApiCall") as (...args: unknown[]) => unknown)(
			...args,
		),
}));
vi.mock("nuxt/server", async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	useRuntimeConfig: (...args: unknown[]) =>
		(Reflect.get(globalThis, "useRuntimeConfig") as (...args: unknown[]) => unknown)(...args),
}));
vi.mock("#server/utils/errors", () => ({
	errors: (...args: unknown[]) =>
		(Reflect.get(globalThis, "errors") as (...args: unknown[]) => unknown)(...args),
}));
vi.mock("#server/utils/ApiTransformers", () => ({
	flattenGuild: (...args: unknown[]) =>
		(Reflect.get(globalThis, "flattenGuild") as (...args: unknown[]) => unknown)(...args),
}));
vi.mock("#server/utils/guildNameToAcronym", () => ({
	guildNameToAcronym: (...args: unknown[]) =>
		(Reflect.get(globalThis, "guildNameToAcronym") as (...args: unknown[]) => unknown)(...args),
}));

describe("the server list of a user", () => {
	const user = {
		id: userId,
		username: "user",
		discriminator: "0",
		avatar: null,
		global_name: null,
	};
	const userGuild = (id: string): RESTAPIPartialCurrentUserGuild => ({
		id,
		name: `Guild ${id}`,
		icon: null,
		owner: true,
		permissions: "8",
		features: [],
	});
	// More servers than one round of probes, so the bot's own list is worth reading.
	const userGuilds = Array.from({ length: 40 }, (_, index) => userGuild(String(1000 + index)));
	const botGuild = (id: string) => ({ id, name: `Guild ${id}` });
	const fullPage = (from: number) =>
		Array.from({ length: 200 }, (_, index) => botGuild(String(from + index)));

	const stored = new Map<string, unknown>();

	beforeEach(() => {
		vi.clearAllMocks();
		guildCache.clear();
		forgetBotGuildList();
		stored.clear();
		mockMembersGet.mockRejectedValue(new Error("no member"));
		mockSettings.mockResolvedValue({
			rolesAdmin: [],
			permissionsUsers: [],
			permissionsRoles: [],
		});
		mockGuildsGet.mockImplementation(async (id: string) => ({ ...mockApiGuild, id }));
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	async function serverList(fresh = false) {
		const result = await transformOauthGuildsAndUser({ user, guilds: userGuilds } as never, {
			fresh,
			waitUntil: keepAlive,
		});
		return result.transformedGuilds ?? [];
	}

	function onWorkers() {
		vi.stubGlobal("navigator", { userAgent: "Cloudflare-Workers" });
		vi.stubGlobal("useStorage", () => ({
			getItem: async (key: string) => stored.get(key) ?? null,
			hasItem: async (key: string) => stored.has(key),
			setItem: async (key: string, value: unknown) => {
				stored.set(key, value);
			},
			removeItem: async (key: string) => {
				stored.delete(key);
			},
		}));
	}

	it("asks Discord only for the servers the bot is in", async () => {
		mockBotGuilds.mockResolvedValue([botGuild("1003"), botGuild("1017"), botGuild("9999")]);

		const guilds = await serverList();

		expect(mockGuildsGet.mock.calls.map(([id]) => id)).toEqual(["1003", "1017"]);
		expect(guilds.filter((guild) => guild.wolfstarIsIn).map((guild) => guild.id)).toEqual([
			"1003",
			"1017",
		]);
		expect(guilds).toHaveLength(40);
	});

	it("starts a ready server's member read while another server's probe is unfinished", async () => {
		mockBotGuilds.mockResolvedValue([botGuild("1003"), botGuild("1017")]);
		let finish: (value: unknown) => void = () => {};
		mockGuildsGet.mockImplementation((id: string) =>
			id === "1003"
				? new Promise((resolve) => {
						finish = resolve;
					})
				: Promise.resolve({ ...mockApiGuild, id }),
		);
		const pending = transformOauthGuildsAndUser(
			{
				user,
				guilds: userGuilds.map((guild) => ({ ...guild, owner: false })),
			},
			{ waitUntil: keepAlive },
		);
		try {
			await vi.waitFor(() => expect(mockMembersGet).toHaveBeenCalledWith("1017", userId), {
				timeout: 100,
			});
		} finally {
			finish({ ...mockApiGuild, id: "1003" });
			await pending;
		}
		const result = await pending;
		expect(
			result.transformedGuilds
				?.filter((guild) => guild.wolfstarIsIn)
				.map((guild) => guild.id),
		).toEqual(["1003", "1017"]);
	});

	it("reads settings while the server's member request is unfinished", async () => {
		mockBotGuilds.mockResolvedValue([botGuild("1003")]);
		let finish: (value: unknown) => void = () => {};
		mockMembersGet.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finish = resolve;
				}),
		);
		const pending = transformOauthGuildsAndUser(
			{
				user,
				guilds: userGuilds.map((guild) => ({ ...guild, owner: false })),
			},
			{ waitUntil: keepAlive },
		);
		try {
			await vi.waitFor(() => expect(mockSettings).toHaveBeenCalledWith("1003"), {
				timeout: 100,
			});
		} finally {
			finish({ user: { id: userId }, roles: [] });
			await pending;
		}
		const result = await pending;
		expect(result.transformedGuilds?.find((guild) => guild.id === "1003")?.wolfstarIsIn).toBe(
			true,
		);
	});

	it("uses the bot list that was started alongside the OAuth read", async () => {
		const result = await transformOauthGuildsAndUser(
			{ user, guilds: userGuilds },
			{
				waitUntil: keepAlive,
				prefetchedBotGuildIds: Promise.resolve(new Set(["1003"])),
			},
		);
		expect(
			result.transformedGuilds
				?.filter((guild) => guild.wolfstarIsIn)
				.map((guild) => guild.id),
		).toEqual(["1003"]);
		expect(mockBotGuilds).not.toHaveBeenCalled();
	});

	it("does not wait on a prefetched bot list for a small account", async () => {
		let finish: (value: ReadonlySet<string> | null) => void = () => {};
		const prefetchedBotGuildIds = new Promise<ReadonlySet<string> | null>((resolve) => {
			finish = resolve;
		});
		const pending = transformOauthGuildsAndUser(
			{ user, guilds: userGuilds.slice(0, 3) },
			{ prefetchedBotGuildIds, waitUntil: keepAlive },
		);
		try {
			await vi.waitFor(() => expect(mockGuildsGet).toHaveBeenCalledTimes(3), {
				timeout: 100,
			});
		} finally {
			finish(null);
			await pending;
		}
		expect((await pending).transformedGuilds?.map((guild) => guild.id)).toEqual([
			"1000",
			"1001",
			"1002",
		]);
	});

	it("still propagates a settings failure when a member's access must be checked", async () => {
		mockBotGuilds.mockResolvedValue([botGuild("1003")]);
		mockMembersGet.mockResolvedValue({ user: { id: userId }, roles: [] });
		const error = new Error("Database unavailable");
		mockSettings.mockRejectedValue(error);
		await expect(
			transformOauthGuildsAndUser(
				{
					user,
					guilds: userGuilds.map((guild) => ({ ...guild, owner: false })),
				},
				{ waitUntil: keepAlive },
			),
		).rejects.toBe(error);
	});

	it("keeps the OAuth fallback when both the member and speculative settings read fail", async () => {
		mockBotGuilds.mockResolvedValue([botGuild("1003")]);
		mockSettings.mockRejectedValue(new Error("Database unavailable"));
		const result = await transformOauthGuildsAndUser(
			{
				user,
				guilds: userGuilds.map((guild) => ({ ...guild, owner: false, permissions: "32" })),
			},
			{ waitUntil: keepAlive },
		);
		expect(result.transformedGuilds?.find((guild) => guild.id === "1003")).toMatchObject({
			manageable: true,
			wolfstarIsIn: true,
		});
	});

	it("answers the OAuth fallback without waiting for settings when the member read fails", async () => {
		const waitUntil = vi.fn();
		mockBotGuilds.mockResolvedValue([botGuild("1003")]);
		mockMembersGet.mockRejectedValue(new Error("Unknown Member"));
		mockSettings.mockImplementation(() => new Promise(() => {}));
		const result = await transformOauthGuildsAndUser(
			{
				user,
				guilds: userGuilds.map((guild) => ({ ...guild, owner: false, permissions: "32" })),
			},
			{ waitUntil },
		);
		expect(result.transformedGuilds?.find((guild) => guild.id === "1003")).toMatchObject({
			manageable: true,
			wolfstarIsIn: true,
		});
		// The settings read nobody awaits still belongs to the request.
		expect(waitUntil).toHaveBeenCalledOnce();
	});

	it("reads the bot's list page after page", async () => {
		mockBotGuilds.mockResolvedValueOnce(fullPage(1)).mockResolvedValueOnce([botGuild("1005")]);

		const guilds = await serverList();

		expect(mockBotGuilds).toHaveBeenNthCalledWith(2, { limit: 200, after: "200" });
		expect(guilds.filter((guild) => guild.wolfstarIsIn).map((guild) => guild.id)).toEqual([
			"1005",
		]);
	});

	it("asks for every server when the bot's list is longer than the probes it saves", async () => {
		mockBotGuilds.mockImplementation(async ({ after }: { after?: string }) =>
			fullPage(Number(after ?? 0) + 1),
		);

		const guilds = await serverList();

		expect(mockBotGuilds).toHaveBeenCalledTimes(3);
		expect(mockGuildsGet).toHaveBeenCalledTimes(40);
		expect(guilds.every((guild) => guild.wolfstarIsIn)).toBe(true);
	});

	it("asks for every server when Discord does not list the bot's servers", async () => {
		mockBotGuilds.mockRejectedValue(
			Object.assign(new Error("Service unavailable"), { status: 503 }),
		);

		await serverList();

		expect(mockGuildsGet).toHaveBeenCalledTimes(40);
	});

	it("asks for each server without the bot's list when there are few", async () => {
		await transformOauthGuildsAndUser({ user, guilds: userGuilds.slice(0, 3) } as never, {
			waitUntil: keepAlive,
		});

		expect(mockBotGuilds).not.toHaveBeenCalled();
		expect(mockGuildsGet).toHaveBeenCalledTimes(3);
	});

	it("reads the bot's list once for the server lists of a minute", async () => {
		mockBotGuilds.mockResolvedValue([botGuild("1003")]);

		await serverList();
		await serverList();

		expect(mockBotGuilds).toHaveBeenCalledTimes(1);
	});

	it("reads the bot's list again on a refresh", async () => {
		mockBotGuilds.mockResolvedValueOnce([]).mockResolvedValueOnce([botGuild("1003")]);

		await serverList();
		const guilds = await serverList(true);

		expect(mockBotGuilds).toHaveBeenCalledTimes(2);
		expect(guilds.filter((guild) => guild.wolfstarIsIn).map((guild) => guild.id)).toEqual([
			"1003",
		]);
	});

	it("reads the bot's list again after Discord failed", async () => {
		mockBotGuilds
			.mockRejectedValueOnce(Object.assign(new Error("Service unavailable"), { status: 503 }))
			.mockResolvedValueOnce([botGuild("1003")]);

		await serverList();
		await serverList();

		expect(mockBotGuilds).toHaveBeenCalledTimes(2);
	});

	it("on Workers, answers with the list another isolate shared", async () => {
		onWorkers();
		stored.set("discord:bot-guilds", {
			at: Date.now() - 30_000,
			value: { kind: "Listed", ids: ["1003"] },
		});

		const guilds = await serverList();

		expect(mockBotGuilds).not.toHaveBeenCalled();
		expect(guilds.filter((guild) => guild.wolfstarIsIn).map((guild) => guild.id)).toEqual([
			"1003",
		]);
	});

	it("on Workers, shares the list it read", async () => {
		onWorkers();
		mockBotGuilds.mockResolvedValue([botGuild("1003")]);

		await serverList();
		await vi.waitFor(() => expect(stored.has("discord:bot-guilds")).toBe(true));

		expect(stored.get("discord:bot-guilds")).toMatchObject({
			value: { kind: "Listed", ids: ["1003"] },
		});
	});

	it("on Workers, reads the bot's list from Discord on a refresh", async () => {
		onWorkers();
		stored.set("discord:bot-guilds", { at: Date.now(), value: { kind: "Listed", ids: [] } });
		mockBotGuilds.mockResolvedValue([botGuild("1003")]);

		const guilds = await serverList(true);

		expect(mockBotGuilds).toHaveBeenCalledTimes(1);
		expect(guilds.some((guild) => guild.wolfstarIsIn)).toBe(true);
	});

	it("does not read a list too long again for an hour", async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		mockBotGuilds.mockImplementation(async ({ after }: { after?: string }) =>
			fullPage(Number(after ?? 0) + 1),
		);

		await serverList();
		vi.setSystemTime(Date.now() + 30 * 60_000);
		await serverList();
		vi.useRealTimers();

		expect(mockBotGuilds).toHaveBeenCalledTimes(3);
		expect(mockGuildsGet).toHaveBeenCalledTimes(80);
	});

	it("on Workers, shares a list too long for an hour", async () => {
		onWorkers();
		mockBotGuilds.mockImplementation(async ({ after }: { after?: string }) =>
			fullPage(Number(after ?? 0) + 1),
		);

		await serverList();
		await vi.waitFor(() => expect(stored.has("discord:bot-guilds")).toBe(true));
		forgetBotGuildList();
		const entry = stored.get("discord:bot-guilds") as { at: number };
		entry.at -= 30 * 60_000;
		await serverList();

		expect(mockBotGuilds).toHaveBeenCalledTimes(3);
	});

	it("on Workers, keeps a refresh over a read that started before it", async () => {
		onWorkers();
		stored.set("discord:bot-guilds", { at: Date.now(), value: { kind: "Listed", ids: [] } });
		let releaseOld: (() => void) | undefined;
		const oldRead = new Promise<void>((resolve) => {
			releaseOld = resolve;
		});
		let reads = 0;
		vi.stubGlobal("useStorage", () => ({
			getItem: async (key: string) => {
				const value = stored.get(key) ?? null;
				if (reads++ === 0) await oldRead;
				return value;
			},
			hasItem: async (key: string) => stored.has(key),
			setItem: async (key: string, value: unknown) => {
				stored.set(key, value);
			},
			removeItem: async (key: string) => {
				stored.delete(key);
			},
		}));
		mockBotGuilds.mockResolvedValue([botGuild("1003")]);

		const before = serverList();
		await vi.waitFor(() => expect(reads).toBe(1));
		await serverList(true);
		releaseOld?.();
		await before;
		const after = await serverList();

		expect(after.filter((guild) => guild.wolfstarIsIn).map((guild) => guild.id)).toEqual([
			"1003",
		]);
	});

	it("on Workers, shares a list of several pages that no refresh overtook", async () => {
		onWorkers();
		vi.useFakeTimers({ toFake: ["Date"] });
		mockBotGuilds
			.mockImplementationOnce(async () => {
				vi.setSystemTime(Date.now() + 1_500);
				return fullPage(1);
			})
			.mockResolvedValueOnce([botGuild("1005")]);

		await serverList();
		vi.useRealTimers();

		await vi.waitFor(() =>
			expect(stored.get("discord:bot-guilds")).toMatchObject({ value: { kind: "Listed" } }),
		);
	});

	it("on Workers, does not share a slow list over a newer one", async () => {
		onWorkers();
		vi.useFakeTimers({ toFake: ["Date"] });
		const newer = { at: Date.now() + 500, value: { kind: "Listed", ids: ["1003"] } };
		mockBotGuilds
			.mockImplementationOnce(async () => {
				stored.set("discord:bot-guilds", newer);
				vi.setSystemTime(Date.now() + 1_500);
				return fullPage(1);
			})
			.mockResolvedValueOnce([botGuild("1005")]);

		await serverList();
		vi.useRealTimers();
		await new Promise((resolve) => setTimeout(resolve, 10));

		expect(stored.get("discord:bot-guilds")).toBe(newer);
	});

	it("on Workers, answers with its own read when a refresh failed meanwhile", async () => {
		onWorkers();
		vi.useFakeTimers({ toFake: ["Date"] });
		mockBotGuilds.mockResolvedValueOnce([]);
		await serverList();
		vi.setSystemTime(Date.now() + 20_000);

		stored.set("discord:bot-guilds", {
			at: Date.now(),
			value: { kind: "Listed", ids: ["1003"] },
		});
		let releaseOld: (() => void) | undefined;
		const oldRead = new Promise<void>((resolve) => {
			releaseOld = resolve;
		});
		let held = false;
		vi.stubGlobal("useStorage", () => ({
			getItem: async (key: string) => {
				const value = stored.get(key) ?? null;
				if (!held) {
					held = true;
					await oldRead;
				}
				return value;
			},
			hasItem: async (key: string) => stored.has(key),
			setItem: async (key: string, value: unknown) => {
				stored.set(key, value);
			},
			removeItem: async (key: string) => {
				stored.delete(key);
			},
		}));
		mockBotGuilds.mockRejectedValueOnce(
			Object.assign(new Error("Service unavailable"), { status: 503 }),
		);

		const before = serverList();
		await vi.waitFor(() => expect(held).toBe(true));
		vi.setSystemTime(Date.now() + 5);
		await serverList(true);
		releaseOld?.();
		const guilds = await before;
		vi.useRealTimers();

		expect(guilds.filter((guild) => guild.wolfstarIsIn).map((guild) => guild.id)).toEqual([
			"1003",
		]);
	});
});

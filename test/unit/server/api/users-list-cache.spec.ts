import type { H3Event } from "nitro/h3";
import { H3, HTTPError } from "nitro/h3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { store, transform, invalidateGuild, invalidateUser, source, current, botGuilds } =
	vi.hoisted(() => {
		vi.stubGlobal("seconds", (value: number) => value * 1000);
		return {
			store: new Map<string, unknown>(),
			transform: vi.fn(),
			invalidateGuild: vi.fn(),
			invalidateUser: vi.fn(),
			source: { name: "Before" },
			current: vi.fn(),
			botGuilds: vi.fn(),
		};
	});

vi.mock("evlog", () => ({
	useLogger: () => ({ set: vi.fn(), warn: vi.fn(), error: vi.fn() }),
	createError: (options: { status: number; message: string }) => new HTTPError(options),
}));
vi.mock("nuxt-skew-protection/server", () => ({ isClientOutdated: () => false }));
vi.mock("#server/utils/sentry/metrics", () => ({
	instrumentCacheGet: (_key: string, run: () => unknown) => run(),
	instrumentCachePut: (_key: string, run: () => unknown) => run(),
	withApiMetrics: (_event: unknown, run: () => unknown) => run(),
}));
vi.mock("#server/utils/discord/cache", () => ({
	invalidateGuildCache: invalidateGuild,
	shouldRefreshCurrentUserCache: (event: H3Event) =>
		new URL(event.req.url).searchParams.get("refresh") === "true",
}));
vi.mock("#server/utils/discord/index", () => ({
	getCurrentUser: Object.assign(current, { invalidate: invalidateUser }),
	transformOauthGuildsAndUser: transform,
}));
vi.mock("#server/utils/discord/bot-guilds", () => ({ readBotGuildIds: botGuilds }));
vi.mock("#server/utils/wrappedEventHandler", async (importOriginal) => {
	const original = await importOriginal<typeof import("#server/utils/wrappedEventHandler")>();
	return {
		...original,
		defineWrappedResponseHandler: (
			...[handler, options]: Parameters<typeof original.defineWrappedResponseHandler>
		) =>
			original.defineWrappedResponseHandler(handler, {
				...options,
				rateLimit: { enabled: false },
			}),
	};
});
vi.mock("nitro/cache", async (importOriginal) => {
	const original = await importOriginal<typeof import("nitro/cache")>();
	return {
		...original,
		defineCachedFunction: (
			...[resolve, options]: Parameters<typeof original.defineCachedFunction>
		) =>
			original.defineCachedFunction(resolve, {
				...options,
				storage: {
					get: <T>(key: string) => (store.get(key) as T | undefined) ?? null,
					set: (key: string, value: unknown) => {
						store.set(key, value);
					},
				},
			}),
	};
});

import usersHandler from "#server/api/users/index.get";

function read(user = "first", query = "", extraCookie = "") {
	const app = new H3().get("/api/users", usersHandler);
	return app.fetch(
		new Request(`http://localhost/api/users${query}`, {
			headers: user ? { "x-test-user": user, "cookie": `account=${user}${extraCookie}` } : {},
		}),
	);
}

beforeEach(() => {
	store.clear();
	vi.clearAllMocks();
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.stubGlobal("requireUserSession", async (event: H3Event) => {
		if (event.context.requestSession) return event.context.requestSession;
		const id = event.headers.get("x-test-user");
		if (!id) throw new HTTPError({ status: 401 });
		return (event.context.requestSession = { user: { id }, session: { id: `session-${id}` } });
	});
	vi.stubGlobal("seconds", (value: number) => value * 1000);
	source.name = "Before";
	current.mockImplementation(async (event: H3Event) => {
		if (!event.headers.get("cookie")) throw new HTTPError({ status: 401 });
		return {
			user: { id: event.context.requestSession.user.id },
			guilds: [{ id: "guild", name: source.name }],
		};
	});
	botGuilds.mockResolvedValue(new Set(["guild"]));
	transform.mockImplementation(async ({ user, guilds }) => ({ user, transformedGuilds: guilds }));
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe("server list response cache", () => {
	it("answers repeat reads without repeating the Discord transformation", async () => {
		const first = await read();
		const expected = await first.json();
		const second = await read();
		expect(await second.json()).toEqual(expected);
		expect(transform).toHaveBeenCalledTimes(1);
		expect(second.headers.get("cache-control")).toBe("private, no-store");
	});
	it("keeps each account's server list separate", async () => {
		await (await read("first")).json();
		const second = await read("second");
		expect(await second.json()).toMatchObject({ user: { id: "second" } });
		expect(transform).toHaveBeenCalledTimes(2);
	});
	it("checks authentication before serving a cached list", async () => {
		await (await read()).json();
		expect((await read("")).status).toBe(401);
	});
	it("does not keep a failed Discord read as the next response", async () => {
		transform.mockRejectedValueOnce(new Error("Discord is unavailable"));
		expect((await read()).status).toBe(500);
		expect(await (await read()).json()).toMatchObject({
			transformedGuilds: [{ name: "Before" }],
		});
	});
	it("reads the latest list when manually refreshed", async () => {
		await (await read()).json();
		source.name = "After";
		const refreshed = await read("first", "?refresh=true");
		expect(await refreshed.json()).toMatchObject({ transformedGuilds: [{ name: "After" }] });
		expect(invalidateGuild).toHaveBeenCalledWith("guild");
		expect(invalidateUser).toHaveBeenCalledOnce();
		expect(await (await read()).json()).toMatchObject({
			transformedGuilds: [{ name: "After" }],
		});
	});
	it("keeps its cached list when an unrelated cookie changes", async () => {
		await (await read()).json();
		source.name = "After";
		expect(await (await read("first", "", "; theme=light")).json()).toMatchObject({
			transformedGuilds: [{ name: "Before" }],
		});
	});
	it("refuses an invalid refresh query", async () => {
		expect((await read("first", "?refresh=invalid")).status).toBe(400);
	});
	it("starts reading the bot list before the user list has finished", async () => {
		let finish: (value: unknown) => void = () => {};
		current.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finish = resolve;
				}),
		);
		const pending = read();
		try {
			await vi.waitFor(() => expect(botGuilds).toHaveBeenCalledOnce(), { timeout: 100 });
		} finally {
			finish({ user: { id: "first" }, guilds: [{ id: "guild", name: "Before" }] });
			await pending;
		}
		expect(await (await pending).json()).toMatchObject({ user: { id: "first" } });
	});
	it("rebuilds the list once its one-minute retention window ends", async () => {
		await (await read()).json();
		source.name = "After";
		vi.setSystemTime(Date.now() + 61_000);
		const next = await read();
		expect(await next.json()).toMatchObject({ transformedGuilds: [{ name: "After" }] });
	});

	it("answers with the previous list while Discord is still refreshing it", async () => {
		await (await read()).json();
		vi.setSystemTime(Date.now() + 16_000);
		let finish: (value: unknown) => void = () => {};
		transform.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finish = resolve;
				}),
		);
		const stale = await read();
		expect(await stale.json()).toMatchObject({ transformedGuilds: [{ name: "Before" }] });
		finish({ user: { id: "first" }, transformedGuilds: [{ id: "guild", name: "After" }] });
		await vi.waitFor(async () => {
			expect(await (await read()).json()).toMatchObject({
				transformedGuilds: [{ name: "After" }],
			});
		});
	});
});

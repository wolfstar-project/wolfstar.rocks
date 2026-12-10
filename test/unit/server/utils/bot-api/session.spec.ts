import type { BotSessionData } from "#server/utils/bot-api/session";
import { createDecipheriv } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { config, fetchMock } = vi.hoisted(() => {
	const config = {
		botApiOauthSecret: "0123456789abcdef0123456789abcdef",
		botApiOauthCookie: "WOLFSTAR_AUTH",
		public: { apiBaseUrl: "https://api.wolfstar.test" },
	};
	const fetchMock = vi.fn();
	const globals = globalThis as Record<string, unknown>;
	globals["useRuntimeConfig"] = () => config;
	return { config, fetchMock };
});

vi.mock("ofetch", () => ({ $fetch: fetchMock }));

// workerd encodes every chunk to base64 on its own, so the padding of one chunk
// lands in the middle of the string. Node holds a partial group back.
vi.mock("node:crypto", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:crypto")>();
	return {
		...actual,
		createCipheriv: (...args: Parameters<typeof actual.createCipheriv>) => {
			const cipher = actual.createCipheriv(...args);
			const update = cipher.update.bind(cipher) as (data: string, inEnc: "utf8") => Buffer;
			const final = cipher.final.bind(cipher) as () => Buffer;
			Object.assign(cipher, {
				update: (data: string, inEnc: "utf8", out?: "base64") => {
					const bytes = update(data, inEnc);
					return out === "base64" ? bytes.toString("base64") : bytes;
				},
				final: (out?: "base64") => {
					const bytes = final();
					return out === "base64" ? bytes.toString("base64") : bytes;
				},
			});
			return cipher;
		},
	};
});

vi.mock("#server/utils/sentry/metrics", () => ({
	instrumentBotApiCall: (_route: string, run: () => unknown) => run(),
}));

import {
	BotBridgeSessionToken,
	botApiFetch,
	encryptBotSession,
} from "#server/utils/bot-api/session";

const secret = config.botApiOauthSecret;

/** The bot's `Auth#decrypt`, as `projects/bot/src/lib/api/Auth.ts` reads a cookie. */
function botDecrypt(token: string, key: string): BotSessionData | null {
	const [data = "", iv = ""] = token.split(".");
	try {
		const decipher = createDecipheriv("aes-256-cbc", key, Buffer.from(iv, "base64"));
		const parsed = JSON.parse(
			decipher.update(data, "base64", "utf8") + decipher.final("utf8"),
		) as BotSessionData;
		return parsed.expires >= Date.now() ? parsed : null;
	} catch {
		return null;
	}
}

const session: BotSessionData = {
	id: "266624760782258186",
	token: "",
	refresh: "",
	expires: Date.now() + 60_000,
};

describe("encryptBotSession", () => {
	it("is read back by the bot with the same secret", () => {
		expect(botDecrypt(encryptBotSession(session, secret), secret)).toStrictEqual(session);
	});

	it("is read back by the bot when the runtime encodes each chunk to base64 alone", () => {
		const encrypted = encryptBotSession(session, secret);

		expect(encrypted.split(".")[0]).toMatch(/^[a-z0-9+/]+={0,2}$/i);
		expect(botDecrypt(encrypted, secret)).toStrictEqual(session);
	});

	it("draws a new IV each time, so two sessions never look alike", () => {
		const first = encryptBotSession(session, secret);
		const second = encryptBotSession(session, secret);

		expect(first.split(".")[1]).not.toBe(second.split(".")[1]);
		expect(first).not.toBe(second);
	});

	it("is refused by the bot once it expired, or with another secret", () => {
		const expired = encryptBotSession({ ...session, expires: Date.now() - 1 }, secret);

		expect(botDecrypt(expired, secret)).toBeNull();
		expect(
			botDecrypt(encryptBotSession(session, secret), "fedcba9876543210fedcba9876543210"),
		).toBeNull();
	});
});

describe("botApiFetch", () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: Date.UTC(2026, 10, 4) });
		fetchMock.mockReset().mockResolvedValue({ ok: true });
	});

	afterEach(() => {
		vi.useRealTimers();
		config.botApiOauthSecret = secret;
	});

	it("calls the API as the user, with a session that lives a minute", async () => {
		await expect(
			botApiFetch("266624760782258186", "/appeals/254360814063058944"),
		).resolves.toStrictEqual({ ok: true });

		const [url, init] = fetchMock.mock.calls[0] as [
			string,
			{ method: string; headers: Record<string, string> },
		];
		expect(url).toBe("https://api.wolfstar.test/appeals/254360814063058944");
		expect(init.method).toBe("GET");

		const cookie = init.headers["Cookie"] ?? "";
		expect(cookie.startsWith("WOLFSTAR_AUTH=")).toBe(true);
		const value = decodeURIComponent(cookie.slice("WOLFSTAR_AUTH=".length));
		expect(botDecrypt(value, secret)).toStrictEqual({
			id: "266624760782258186",
			token: BotBridgeSessionToken,
			refresh: "",
			expires: Date.UTC(2026, 10, 4) + 60_000,
		});
	});

	it("carries a token, as the bot's `authenticated()` answers 401 to a session without one", async () => {
		await botApiFetch("266624760782258186", "/appeals/254360814063058944");

		const [, init] = fetchMock.mock.calls[0] as [string, { headers: Record<string, string> }];
		const value = decodeURIComponent(
			(init.headers["Cookie"] ?? "").slice("WOLFSTAR_AUTH=".length),
		);
		expect(Boolean(botDecrypt(value, secret)?.token)).toBe(true);
	});

	it("sends the body of a POST", async () => {
		await botApiFetch("1", "/appeals/2/builtin", {
			method: "POST",
			body: { caseId: 3, answers: {} },
		});

		expect(fetchMock).toHaveBeenCalledWith(
			"https://api.wolfstar.test/appeals/2/builtin",
			expect.objectContaining({ method: "POST", body: { caseId: 3, answers: {} } }),
		);
	});

	it("sends the body of a PATCH, and a DELETE with none", async () => {
		await botApiFetch("1", "/guilds/2/cases/3", { method: "PATCH", body: { reason: "Spam" } });
		await botApiFetch("1", "/guilds/2/cases/3", { method: "DELETE" });

		expect(fetchMock).toHaveBeenNthCalledWith(
			1,
			"https://api.wolfstar.test/guilds/2/cases/3",
			expect.objectContaining({ method: "PATCH", body: { reason: "Spam" } }),
		);
		const [, remove] = fetchMock.mock.calls[1] as [string, Record<string, unknown>];
		expect(remove["method"]).toBe("DELETE");
		expect(remove).not.toHaveProperty("body");
	});

	it("answers 503 without calling the bot when the bridge has no secret", () => {
		config.botApiOauthSecret = "";

		expect(() => botApiFetch("1", "/appeals/2")).toThrow(
			expect.objectContaining({
				status: 503,
				message: "Appeals cannot be sent from the website right now",
			}),
		);
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

// Mock the explicit server imports at the same boundaries as the former globals.
vi.mock("nuxt/server", async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	useRuntimeConfig: (...args: unknown[]) =>
		(Reflect.get(globalThis, "useRuntimeConfig") as (...args: unknown[]) => unknown)(...args),
}));

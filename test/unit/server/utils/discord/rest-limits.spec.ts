import {
	boundedRestOptions,
	MAX_RATE_LIMIT_WAIT_MS,
	observeRateLimits,
} from "#server/utils/discord/rest-limits";
import { REST } from "@discordjs/rest";
import { log } from "evlog";
import { describe, expect, it, vi } from "vitest";

const rateLimit = (timeToReset: number) =>
	({ timeToReset }) as Parameters<typeof boundedRestOptions.rejectOnRateLimit>[0];

describe("boundedRestOptions", () => {
	it("waits out a short rate limit", () => {
		expect(boundedRestOptions.rejectOnRateLimit(rateLimit(MAX_RATE_LIMIT_WAIT_MS))).toBe(false);
	});

	it("rejects a rate limit that outlasts the wait", () => {
		expect(boundedRestOptions.rejectOnRateLimit(rateLimit(MAX_RATE_LIMIT_WAIT_MS + 1))).toBe(
			true,
		);
	});
});

describe("observeRateLimits", () => {
	it("logs a rate limit event and returns the client", () => {
		const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
		const rest = new REST();

		expect(observeRateLimits(rest)).toBe(rest);
		rest.emit("rateLimited", {
			global: false,
			method: "GET",
			route: "/guilds/:id",
			scope: "user",
			timeToReset: 1000,
			retryAfter: 1000,
		} as never);

		expect(warn).toHaveBeenCalledWith("discord", expect.stringContaining("GET /guilds/:id"));
		warn.mockRestore();
	});
});

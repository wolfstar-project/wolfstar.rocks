import type { RateLimitData, REST, RESTOptions } from "@discordjs/rest";
import { RESTEvents } from "@discordjs/rest";
import { log } from "evlog";

/** The longest a Discord call sleeps on a rate limit before it fails, in milliseconds. */
export const MAX_RATE_LIMIT_WAIT_MS = 4000;

/** The longest one Discord request may take before it is aborted, in milliseconds. */
export const DISCORD_REQUEST_TIMEOUT_MS = 8000;

/**
 * The limits of every Discord REST client of the server. A cached resolver gives
 * up after 30 seconds (ocache's `maxResolveTime`), and the client's own defaults
 * (15 seconds a request, three retries, a sleep for as long as a rate limit says)
 * go past that: the caller then saw an opaque timeout with no word of Discord.
 * With these limits a slow call ends in time, and says what it was waiting on.
 */
export const boundedRestOptions = {
	timeout: DISCORD_REQUEST_TIMEOUT_MS,
	retries: 1,
	rejectOnRateLimit: (info: RateLimitData) => info.timeToReset > MAX_RATE_LIMIT_WAIT_MS,
} satisfies Partial<RESTOptions>;

/** Logs each rate limit the client runs into, so a slow call can be traced to it. */
export function observeRateLimits(rest: REST): REST {
	rest.on(RESTEvents.RateLimited, (info) => {
		log.warn(
			"discord",
			`rate limited ${info.method} ${info.route} (${info.scope}${info.global ? ", global" : ""}): reset in ${info.timeToReset} ms, retry after ${info.retryAfter} ms`,
		);
	});
	return rest;
}

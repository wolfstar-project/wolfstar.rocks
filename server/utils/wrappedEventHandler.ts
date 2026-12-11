import type { AppSession } from "#nuxt-better-auth";
import type { CachedHandlerOptions } from "nitro/types";
import { createHash } from "node:crypto";
import { createKeyedLock } from "#server/utils/keyed-lock";
import { omit } from "#server/utils/shared";
import { type PartialRateLimit, type RateLimit, RateLimitSchema } from "#shared/schemas";
import { CLIENT_OUTDATED_MESSAGE } from "#shared/utils/skew-protection";
import { cast, isObject } from "@sapphire/utilities";
import * as Sentry from "@sentry/nuxt";
import { useLogger, createError } from "evlog";
import { defineCachedHandler as cachedEventHandler } from "nitro/cache";
import { setResponseHeader, defineEventHandler } from "nitro/h3";
import { type H3Error, type H3Event, type HTTPEvent, isEvent } from "nitro/h3";
import { useKV as useStorage } from "nitro/kv";
import { isClientOutdated } from "nuxt-skew-protection/server";
import { getRequestIP, getRequestURL } from "nuxt/server";
import { isDevelopment } from "std-env";
import { ValiError, parse } from "valibot";
import { instrumentCacheGet, instrumentCachePut, withApiMetrics } from "./sentry/metrics";

type WrappedLogger = ReturnType<typeof useLogger<Record<string, unknown>>>;

/**
 * Hash a string value for logging (privacy protection)
 */
function hashValue(value: string): string {
	return createHash("sha256").update(value).digest("hex").slice(0, 12);
}

const rateLimitStorage = useStorage("wolfstar:ratelimiter");

interface DefinedWrappedResponseHandlerOptions {
	onError?: (logger: ReturnType<typeof useLogger>, error: any | Error | H3Error) => void;
	auth?: boolean;
	rateLimit?: PartialRateLimit;
	/**
	 * Per-request authorization (e.g. guild permission checks) that must run
	 * before any cached data resolution. Unlike the handler body, this executes
	 * on EVERY request — including warm cache hits — so revoked permissions are
	 * always enforced.
	 */
	authorize?: (event: H3Event, session: AppSession | null) => Promise<void> | void;
}

interface DefinedWrappedCachedResponseHandlerOptions
	extends DefinedWrappedResponseHandlerOptions, Omit<CachedHandlerOptions, "onError" | "getKey"> {
	/** The cache key, read from the route's event (its params, its query). */
	getKey?: (event: H3Event) => string | Promise<string>;
}

/**
 * Nitro v3 types the event a cached handler keys on as a bare `HTTPEvent`, but
 * hands it the route's own event, which carries the router params.
 */
function requireRouteEvent(event: HTTPEvent): H3Event {
	if (isEvent(event)) return event;
	throw new TypeError("A cached handler was keyed on an event without its route");
}

/**
 * Extracts a unique identifier for rate limiting purposes
 * @param event - The H3 event object
 * @param session - The user session (if authenticated)
 * @param ipHeader - Custom header to use for IP detection (optional)
 * @returns User ID if authenticated, otherwise IP address
 */
function getIdentifier(event: H3Event, session: AppSession | null, ipHeader?: string): string {
	if (session) {
		return session.user.id;
	}

	// Try custom IP header first if provided
	if (ipHeader) {
		const customIp = event.headers.get(ipHeader);
		if (customIp) {
			return customIp;
		}
	}

	// Fallback to standard IP detection
	return (
		getRequestIP(event, { xForwardedFor: true }) ??
		getRequestIP(event) ??
		event.headers.get("X-Real-IP") ??
		event.headers.get("X-Cluster-Client-IP") ??
		"unknown"
	);
}

function normalizeRateLimitOptions(
	options: PartialRateLimit | undefined,
	log: ReturnType<typeof useLogger>,
): RateLimit {
	try {
		// Validate and normalize — valibot applies schema defaults for missing fields
		return parse(RateLimitSchema, options ?? {});
	} catch (error) {
		if (error instanceof ValiError) {
			isDevelopment && log.warn("Rate limit options validation failed, using defaults");
		}

		// Fallback to defaults on validation error
		return parse(RateLimitSchema, {});
	}
}

/**
 * Named `resolveHandlerSession`, not `getUserSession`: @nuxtjs/better-auth
 * auto-imports a server util of that name into every `server/` file, and a
 * local declaration silently shadows it for the whole module.
 */
async function resolveHandlerSession(
	options: DefinedWrappedResponseHandlerOptions,
	event: H3Event,
): Promise<AppSession | null> {
	if (options.auth) {
		return await requireUserSession(event);
	}
	return null;
}

// In-process keyed mutex that serializes read-modify-write cycles per storage
// key. The production driver (Cloudflare KV) exposes no atomic
// compare-and-swap primitive, so this bounds reservation races to the single
// server instance; cross-instance races remain possible and are an accepted
// limitation of the storage backend.
const withKeyLock = createKeyedLock();

interface FixedWindowState {
	windowStart?: number;
	count?: number;
}

interface SlidingWindowState {
	timestamps?: number[];
}

type Reservation =
	| { allowed: false; msUntilReset: number; resetAt: number }
	| {
			allowed: true;
			remaining: number;
			resetAt: number;
			/** Identifies this request's own reservation for targeted rollback */
			token: { windowStart: number } | { timestamp: number };
	  };

async function readRateLimitState(
	storageKey: string,
	log: WrappedLogger,
): Promise<Record<string, unknown> | null> {
	// Explicit fail-open policy: if the rate-limit storage cannot be read the
	// request proceeds without a reservation instead of turning storage outages
	// into a full API outage. Writes below share the same policy.
	try {
		const saved = await instrumentCacheGet(storageKey, () =>
			rateLimitStorage.getItem(storageKey),
		);
		return saved && isObject(saved) ? cast<Record<string, unknown>>(saved) : null;
	} catch (error) {
		log.warn(`Storage read failed for ${storageKey}: ${error}`);
		return null;
	}
}

/**
 * Keeps the counter for as long as its window lasts. A route's counter is only
 * read again by the same member's next call to it, so without an expiry every
 * route a member ever opened would leave a key in storage for good. (Workers KV
 * keeps a key for at least 60 seconds whatever it is given.)
 */
async function persistRateLimitState(
	storageKey: string,
	state: Record<string, unknown>,
	windowMs: number,
	log: WrappedLogger,
): Promise<void> {
	const ttl = Math.ceil(windowMs / 1000);
	try {
		await instrumentCachePut(storageKey, () =>
			rateLimitStorage.setItem(storageKey, state, { ttl }),
		);
	} catch (error) {
		log.warn(`Storage write failed for ${storageKey}: ${error}`);
	}
}

async function reserveFixed(
	storageKey: string,
	limit: number,
	windowMs: number,
	log: WrappedLogger,
): Promise<Reservation> {
	return withKeyLock(storageKey, async () => {
		const now = Date.now();
		const state = (await readRateLimitState(storageKey, log)) as FixedWindowState | null;
		let windowStart = typeof state?.windowStart === "number" ? state.windowStart : now;
		let count = typeof state?.count === "number" ? state.count : 0;

		// Reset window if expired
		if (now >= windowStart + windowMs) {
			windowStart = now;
			count = 0;
		}

		const resetAt = windowStart + windowMs;
		if (limit - count <= 0) {
			return { allowed: false, msUntilReset: resetAt - now, resetAt };
		}

		count += 1;
		await persistRateLimitState(storageKey, { count, windowStart }, windowMs, log);
		return {
			allowed: true,
			remaining: Math.max(0, limit - count),
			resetAt,
			token: { windowStart },
		};
	});
}

async function rollbackFixed(
	storageKey: string,
	token: { windowStart: number },
	windowMs: number,
	log: WrappedLogger,
): Promise<void> {
	await withKeyLock(storageKey, async () => {
		const state = (await readRateLimitState(storageKey, log)) as FixedWindowState | null;
		// Roll back only our own reservation: the decrement applies solely to
		// the window we reserved in — after a rollover the token is void
		if (
			state &&
			state.windowStart === token.windowStart &&
			typeof state.count === "number" &&
			state.count > 0
		) {
			await persistRateLimitState(
				storageKey,
				{ ...state, count: state.count - 1 },
				windowMs,
				log,
			);
		}
	});
}

async function reserveSliding(
	storageKey: string,
	limit: number,
	windowMs: number,
	log: WrappedLogger,
): Promise<Reservation> {
	return withKeyLock(storageKey, async () => {
		const now = Date.now();
		const state = (await readRateLimitState(storageKey, log)) as SlidingWindowState | null;
		const rawTimestamps = Array.isArray(state?.timestamps)
			? state.timestamps.filter((t): t is number => typeof t === "number")
			: [];
		const windowLowerBound = now - windowMs;
		const timestamps = rawTimestamps.filter((t) => t > windowLowerBound);

		if (timestamps.length >= limit) {
			const oldest = timestamps[0] ?? now;
			return {
				allowed: false,
				msUntilReset: oldest + windowMs - now,
				resetAt: oldest + windowMs,
			};
		}

		timestamps.push(now);
		await persistRateLimitState(storageKey, { timestamps }, windowMs, log);
		const oldest = timestamps[0] ?? now;
		return {
			allowed: true,
			remaining: Math.max(0, limit - timestamps.length),
			resetAt: oldest + windowMs,
			token: { timestamp: now },
		};
	});
}

async function rollbackSliding(
	storageKey: string,
	token: { timestamp: number },
	windowMs: number,
	log: WrappedLogger,
): Promise<void> {
	await withKeyLock(storageKey, async () => {
		const state = (await readRateLimitState(storageKey, log)) as SlidingWindowState | null;
		if (!state || !Array.isArray(state.timestamps)) {
			return;
		}
		// Remove exactly one entry matching OUR reservation timestamp so a
		// failing request never consumes another request's token
		const index = state.timestamps.indexOf(token.timestamp);
		if (index === -1) {
			return;
		}
		const timestamps = [...state.timestamps];
		timestamps.splice(index, 1);
		await persistRateLimitState(storageKey, { timestamps }, windowMs, log);
	});
}

function throwRateLimited(
	event: H3Event,
	details: { msUntilReset: number; resetAt: number },
	meta: { id: string; limit: number; windowType: string; scopeKey: string },
	log: WrappedLogger,
): never {
	log.info("The rate limit has been exceeded", {
		idHash: hashValue(meta.id),
		limit: meta.limit,
		windowType: meta.windowType,
		resetIn: details.msUntilReset,
	});
	setResponseHeader(event, "x-ratelimit-limit", String(meta.limit));
	setResponseHeader(event, "x-ratelimit-remaining", "0");
	setResponseHeader(event, "x-ratelimit-reset", String(Math.floor(details.resetAt / 1000)));
	setResponseHeader(event, "retry-after", String(Math.ceil(details.msUntilReset / 1000)));

	Sentry.metrics.count("rate_limit.hit", 1, {
		attributes: { route: meta.scopeKey, window_type: meta.windowType },
	});

	const rateLimitSpan = Sentry.getActiveSpan();
	if (rateLimitSpan) {
		rateLimitSpan.setAttribute("rate_limit.hit", true);
		rateLimitSpan.setAttribute("rate_limit.route", meta.scopeKey);
		rateLimitSpan.setAttribute("rate_limit.window_type", meta.windowType);
	}

	throw createError({
		message: `Too Many Requests. Try again in ${details.msUntilReset}ms`,
		why: "The number of requests has exceeded the configured limit for this time window",
		fix: "Wait until the rate limit resets before making more requests",
		status: 429,
	});
}

function throwClientOutdated(log: WrappedLogger): never {
	log.info("Outdated client rejected before handler execution");

	throw createError({
		message: CLIENT_OUTDATED_MESSAGE,
		why: "The browser session is running a build that no longer matches the deployed server",
		fix: "Refresh the page to load the latest version",
		status: 409,
	});
}

async function applyWrappedHandlerLogic<D>(
	event: H3Event,
	handler: (event: H3Event) => D | Promise<D>,
	options: DefinedWrappedResponseHandlerOptions,
) {
	const log = useLogger(event, "wrappedHandler");

	// Reject outdated browser sessions before auth, rate limiting, or cached
	// resolution so stale clients never consume quota or receive new-server data.
	if (!isDevelopment && isClientOutdated(event)) {
		throwClientOutdated(log);
	}

	const session = await resolveHandlerSession(options, event);
	const id = getIdentifier(event, session, options.rateLimit?.ipHeader);

	// Run per-request authorization before rate limiting and the (possibly
	// cached) handler so denied requests never consume quota and permission
	// checks are never skipped by a warm cache hit
	if (options.authorize) {
		await options.authorize(event, session);
	}

	const invoke = async () => handler(event);

	// Normalize options (includes new `scope`)
	const {
		enabled,
		limit,
		window: windowMs,
		type: windowType,
		scope,
		whitelist,
		countFailures,
	} = normalizeRateLimitOptions(options.rateLimit, log);

	// If rate limiting is disabled, run the handler without touching storage
	if (!enabled) {
		return await invoke();
	}

	// Check if IP is whitelisted (skip rate limiting for whitelisted IPs)
	if (!session && whitelist.length > 0 && whitelist.includes(id)) {
		return await invoke();
	}

	// Build storage key: method:path:user by default (one counter per route), or one per user for all routes when scope === "global"
	const { method } = event.req;
	// The route's pattern (`/api/guilds/:guild/settings`), not the URL: with the
	// URL each guild or row would get a counter of its own, so the limit would
	// not be the route's and the storage would grow with every ID a member opens
	const { pathname } = getRequestURL(event);
	const normalizedPath =
		pathname.endsWith("/") && pathname !== "/" ? pathname.slice(0, -1) : pathname;
	const scopeKey = `${method}:${event.context.matchedRoute?.route ?? normalizedPath}`;
	const storageKey =
		scope === "route" ? `rate-limiter-state:${scopeKey}:${id}` : `rate-limiter-state:${id}`;

	if (windowType !== "fixed" && windowType !== "sliding") {
		// Fallback: if an unknown windowType is provided, just run the handler
		return await invoke();
	}

	const reservation =
		windowType === "fixed"
			? await reserveFixed(storageKey, limit, windowMs, log)
			: await reserveSliding(storageKey, limit, windowMs, log);

	if (!reservation.allowed) {
		throwRateLimited(event, reservation, { id, limit, windowType, scopeKey }, log);
	}

	setResponseHeader(event, "x-ratelimit-limit", String(limit));
	setResponseHeader(event, "x-ratelimit-remaining", String(reservation.remaining));
	setResponseHeader(event, "x-ratelimit-reset", String(Math.floor(reservation.resetAt / 1000)));
	setResponseHeader(event, "date", new Date().toUTCString());

	try {
		return await invoke();
	} catch (error) {
		// On handler error, roll back this request's own reservation so
		// failures don't consume quota, unless the route counts them
		if (countFailures) throw error;
		if ("windowStart" in reservation.token) {
			await rollbackFixed(storageKey, reservation.token, windowMs, log);
		} else {
			await rollbackSliding(storageKey, reservation.token, windowMs, log);
		}
		throw error;
	}
}

export function defineWrappedResponseHandler<D>(
	handler: (event: H3Event) => D | Promise<D>,
	options: DefinedWrappedResponseHandlerOptions = {
		auth: false,
		rateLimit: { enabled: true, limit: 5, type: "fixed", window: 10_000 },
	},
) {
	return defineEventHandler(async (event) => {
		const log = useLogger(event);
		return withApiMetrics(event, async () => {
			try {
				return await applyWrappedHandlerLogic(event, handler, options);
			} catch (error) {
				if (options.onError && typeof options.onError === "function") {
					options.onError(log, error);
				}
				throw error;
			}
		});
	});
}

export function defineWrappedCachedResponseHandler<D>(
	handler: (event: H3Event) => D | Promise<D>,
	options: DefinedWrappedCachedResponseHandlerOptions = {
		auth: false,
		maxAge: 60 * 60,
		rateLimit: { enabled: true, limit: 5, type: "fixed", window: 10_000 },
		swr: true,
	},
) {
	const { getKey, ...rest } = omit(["rateLimit", "auth", "onError", "authorize"], options);
	const opts: CachedHandlerOptions = {
		...rest,
		swr: rest.swr ?? true,
		// ocache rebuilds the request the resolver sees with only the query
		// names in `allowQuery`, none by default, so a resolver read an empty
		// query and validated or filtered nothing. The routes key their entries
		// on the whole query (`getKey`), so the resolver gets all of it too.
		allowQuery: rest.allowQuery ?? true,
		...((options.auth || options.authorize) && { sendCacheControl: false }),
		...(getKey && { getKey: (event: HTTPEvent) => getKey(requireRouteEvent(event)) }),
	};

	// Only the DATA RESOLUTION is cached. Authentication, rate limiting, and
	// the `authorize` hook run in the outer handler on every request — a warm
	// cache hit must never bypass request-specific security checks.
	// Nitro returns a serialized Response. Keep the resolver body type for route inference.
	const cached = cachedEventHandler((event) => handler(event), opts) as unknown as (
		event: H3Event,
	) => D | Promise<D>;

	return defineEventHandler(async (event) => {
		const log = useLogger(event);
		return withApiMetrics(event, async () => {
			try {
				const response = await applyWrappedHandlerLogic(event, cached, options);
				// Set browser policy after internal caching, or no-store disables that cache too.
				// h3 stages the cache's `public, s-maxage` on `event.res` and merges it
				// into the response, so both get the private policy.
				if (options.auth || options.authorize) {
					event.res.headers.set("cache-control", "private, no-store");
					if (response instanceof Response)
						response.headers.set("cache-control", "private, no-store");
				}
				return response;
			} catch (error) {
				if (options.onError && typeof options.onError === "function") {
					options.onError(log, error);
				}
				throw error;
			}
		});
	});
}

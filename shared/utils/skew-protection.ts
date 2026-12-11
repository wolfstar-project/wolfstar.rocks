/**
 * Shared helpers for the `nuxt-skew-protection` integration.
 *
 * Kept free of Nuxt/Vue imports so both the Nitro handler wrapper and the client
 * plugin can use them, and so the branching is unit-testable without an app.
 */

/**
 * Message of the 409 `defineWrappedResponseHandler` sends to a request coming
 * from a build that no longer matches the server. The browser tells that 409 from
 * any other by it: a header set before the throw never reaches the browser, since
 * the error handler builds a response of its own from the error alone.
 */
export const CLIENT_OUTDATED_MESSAGE = "Client version outdated. Please refresh.";

/** Cookie name `nuxt-skew-protection` derives for a root-mounted app. */
export const DEFAULT_SKEW_COOKIE_NAME = "__nkpv";

/** The module's own default retention for the version cookie (7 days). */
export const DEFAULT_SKEW_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

const SAME_SITE_VALUES = ["lax", "none", "strict"] as const;

type SkewCookieSameSite = (typeof SAME_SITE_VALUES)[number];

/**
 * Shape of `runtimeConfig.public.skewProtection.cookie`. Nuxt generates its
 * `sameSite` as a plain `string`, so it has to be narrowed before it can be
 * handed to `useCookie()`.
 */
export interface SkewCookieRuntimeConfig {
	name?: string;
	path?: string;
	maxAge?: number;
	sameSite?: string | boolean;
	domain?: string;
	secure?: boolean;
}

export interface ResolvedSkewCookie {
	name: string;
	options: {
		domain: string | undefined;
		maxAge: number;
		path: string;
		sameSite: SkewCookieSameSite;
		secure: boolean | undefined;
	};
}

function toSameSite(value: string | boolean | undefined): SkewCookieSameSite {
	// A bare `true` is cookie-es' spelling of `Strict`
	if (value === true) return "strict";
	return SAME_SITE_VALUES.find((candidate) => candidate === value) ?? "lax";
}

/**
 * Normalize the module's published cookie config into `useCookie()` options.
 *
 * The attributes have to match the ones the module's Nitro middleware writes:
 * a differing `path`/`domain` makes the browser store a second cookie instead of
 * overwriting the existing one, and the stale value would keep winning.
 */
export function resolveSkewCookie(config?: SkewCookieRuntimeConfig): ResolvedSkewCookie {
	return {
		name: config?.name || DEFAULT_SKEW_COOKIE_NAME,
		options: {
			domain: config?.domain,
			maxAge: config?.maxAge ?? DEFAULT_SKEW_COOKIE_MAX_AGE,
			path: config?.path || "/",
			sameSite: toSameSite(config?.sameSite),
			secure: config?.secure,
		},
	};
}

/**
 * True when a response is the 409 the server sends to an outdated client. The body
 * is read from a clone, so the caller still gets the response untouched.
 */
export async function isClientOutdatedResponse(
	response: Pick<Response, "status" | "clone">,
): Promise<boolean> {
	if (response.status !== 409) return false;
	try {
		const body: unknown = await response.clone().json();
		return (
			typeof body === "object" &&
			body !== null &&
			"message" in body &&
			body.message === CLIENT_OUTDATED_MESSAGE
		);
	} catch {
		return false;
	}
}

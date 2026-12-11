/** What Better Auth's `signIn.social()` is called with for the login hand-off. */
export interface LoginSignInOptions {
	provider: "discord";
	callbackURL: string;
	errorCallbackURL: string;
	/** Per-request authorization parameters; left out for the provider's own `prompt: "consent"`. */
	additionalParams?: Record<string, string>;
}

/** The value of `?prompt=` that makes `/oauth/login` ask for Discord's consent screen. */
const LOGIN_CONSENT_PROMPT = "consent";

/** Where a sign-in lands when the login was opened without a destination. */
const DEFAULT_LOGIN_NEXT = "/app";

/**
 * The sign-in `/oauth/login` starts.
 *
 * Only a login that comes from a protected page starts silent: `/app` (or an
 * alias, or `/guilds/**`) sends a signed-out visitor to `/login?next=…`, and
 * there `prompt=none` tells Discord to skip its authorization screen when the
 * member has already approved exactly these scopes, so they land on the page
 * they asked for without scrolling to an Authorize button. The Login buttons
 * open `/login` with no destination and always get Discord's own screen: the
 * member chose to sign in, nothing should happen behind their back. Discord
 * answers `prompt=none` with an error instead of a code when there is no such
 * grant (a first sign-in, or a scope added since), so that error goes back to
 * `/oauth/login` marked with `?prompt=consent`, which asks again the way the
 * provider is configured, with the consent screen. Only that second attempt
 * reports its errors on the callback page, so a refusal never starts the
 * silent attempt again.
 *
 * @param next A path already checked with `isSafeRedirectPath()`, or `null`
 * when the login was opened without a destination (the Login buttons).
 * @param prompt `consent` for the second attempt; anything else is not.
 */
export function loginSignInOptions(
	next: string | null,
	prompt?: string | null,
): LoginSignInOptions {
	const callbackURL = `/oauth/callback?next=${encodeURIComponent(next ?? DEFAULT_LOGIN_NEXT)}`;
	if (next === null || prompt === LOGIN_CONSENT_PROMPT) {
		return { provider: "discord", callbackURL, errorCallbackURL: "/oauth/callback" };
	}
	return {
		provider: "discord",
		callbackURL,
		errorCallbackURL: `/oauth/login?next=${encodeURIComponent(next)}&prompt=${LOGIN_CONSENT_PROMPT}`,
		additionalParams: { prompt: "none" },
	};
}

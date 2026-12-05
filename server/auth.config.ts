import {
	hostOnlyAuthCookies,
	resolveAuthCookieDomain,
	resolveTrustedOrigins,
} from "#server/utils/auth-origins.ts";
import { createAuthSecondaryStorage } from "#server/utils/auth-rate-limit-storage.ts";
import { invalidateCurrentUserCache } from "#server/utils/discord/cache.ts";
import { createDiscordProviderOptions } from "#server/utils/discord/provider.ts";
import { resolveDiscordRedirectURI } from "#server/utils/oauth-callback.ts";
import { defineServerAuth } from "@nuxtjs/better-auth/config";
import { createAuthMiddleware } from "better-auth/api";
import { openAPI } from "better-auth/plugins/open-api";
import { useKV as useStorage } from "nitro/kv";
import { isDevelopment } from "std-env";

// Adapts the Nitro/unstorage mount to better-auth's SecondaryStorage shape so
// its rate-limit counters survive across serverless invocations.
const authSecondaryStorage = createAuthSecondaryStorage(useStorage("wolfstar:auth-ratelimiter"));

// `secret` and `baseURL` are deliberately absent: @nuxtjs/better-auth injects
// both after this config is resolved (`secret` from NUXT_BETTER_AUTH_SECRET,
// `baseURL` from runtimeConfig.public.siteUrl), and its spread wins over
// anything set here — so declaring them only creates config that looks live.
export default defineServerAuth((ctx) => {
	const cookieDomain = resolveAuthCookieDomain(ctx.runtimeConfig.public.siteUrl);
	// The Discord credentials are required by the runtime config schema, and a
	// prerender throws when it reads a required value its build has no variable
	// for (`NUXT_E8015`). A prerendered page never signs anyone in, and the
	// builds that prerender do not hold the Worker's secrets, so it reads none.
	const discord = import.meta.prerender
		? { clientId: "", clientSecret: "" }
		: ctx.runtimeConfig.discord;
	return {
		...(import.meta.dev ? { plugins: [openAPI({ disableDefaultReference: true })] } : {}),
		socialProviders: {
			discord: createDiscordProviderOptions({
				clientId: discord.clientId,
				clientSecret: discord.clientSecret,
				// Same origin the module resolves `baseURL` from, so the redirect URI
				// sent to Discord and the one replayed during the token exchange can
				// never disagree. `requestOrigin` is only reached when no explicit
				// siteUrl is configured — and in that case the module keys its auth
				// instance cache by origin, so per-origin values stay correct.
				redirectURI: resolveDiscordRedirectURI(
					ctx.runtimeConfig.public.siteUrl || ctx.requestOrigin,
				),
			}),
		},
		// Function form, not an array: the auth instance is cached and shared across
		// requests, so preview-deploy origins have to be resolved per request.
		trustedOrigins: (request) => resolveTrustedOrigins(request),
		advanced: {
			cookiePrefix: ctx.runtimeConfig.session.cookieName,
			// Production's subdomains share the sign-in: see `resolveAuthCookieDomain()`.
			...(cookieDomain && { crossSubDomainCookies: { enabled: true, domain: cookieDomain } }),
			ipAddress: {
				// Cloudflare supplies a single, trusted client IP.
				ipAddressHeaders: ["cf-connecting-ip"],
			},
		},
		secondaryStorage: authSecondaryStorage,
		rateLimit: {
			enabled: !isDevelopment,
			window: 60,
			max: 100,
			storage: "secondary-storage",
			customRules: {
				// Session reads happen during hydration, callback recovery, and tab
				// refreshes. They are cookie-bound and must not prevent a completed
				// OAuth flow from loading its newly-created session.
				"/get-session": false,
				// OAuth sign-in initiation is the only unauthenticated entry point
				// (Discord-only login, no email/password) worth a tighter window.
				"/sign-in/social": { window: 10, max: 5 },
			},
		},
		// Database-less mode: the session lives entirely in a JWE cookie, so
		// `expiresIn` and the cookie cache must describe the same lifetime — the
		// cookie is the session, there is no server-side record to outlive it.
		session: {
			expiresIn: ctx.runtimeConfig.session.maxAge,
			cookieCache: {
				enabled: true,
				maxAge: ctx.runtimeConfig.session.maxAge,
				strategy: "jwe",
			},
		},
		// Also database-less: OAuth state and the linked Discord account are carried
		// in signed cookies instead of `verification`/`account` tables.
		account: {
			storeStateStrategy: "cookie",
			storeAccountCookie: true,
		},
		hooks: {
			after: createAuthMiddleware(async (ctx) => {
				// A browser signed in before the cookies covered the whole domain keeps
				// its host-only copies, which a sign-out with a `Domain` cannot remove:
				// they would keep it signed in. Sign-in and sign-out expire them.
				if (
					cookieDomain &&
					(ctx.path === "/sign-out" || ctx.path === "/callback/discord")
				) {
					const { sessionToken, sessionData, accountData } = ctx.context.authCookies;
					const names = [sessionToken.name, sessionData.name, accountData.name];
					for (const name of hostOnlyAuthCookies(
						ctx.headers?.get("cookie") ?? null,
						names,
					)) {
						ctx.setCookie(name, "", {
							httpOnly: true,
							maxAge: 0,
							path: "/",
							sameSite: "lax",
							secure: true,
						});
					}
				}
				if (ctx.path !== "/callback/discord") {
					return;
				}
				const userId = ctx.context.newSession?.user.id;
				if (!userId) {
					return;
				}
				await invalidateCurrentUserCache(userId).catch(() => {});
			}),
		},
	};
});

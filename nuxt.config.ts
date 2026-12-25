import { auditRedactPreset } from "evlog";
import { createResolver } from "nuxt/kit";
import { isCI, isTest, provider } from "std-env";
import {
	applyWorkerEnv,
	CLOUDFLARE_BINDINGS,
	isPrereleaseWorker,
	isCloudflareBuild,
	WORKER,
} from "./config/cloudflare.ts";
import { cookieControl } from "./config/cookie-control.ts";
import { currentLocales, datetimeFormats, FALLBACK_LOCALE, numberFormats } from "./config/i18n.ts";
import { pwa } from "./config/pwa.ts";
import {
	optionalInteger,
	optionalNumber,
	optionalString,
	requiredString,
	requiredStringWithBuildDefault,
} from "./config/runtime-config.ts";
import { LOCALE_BUNDLES_DIR } from "./modules/i18n-locale-bundles.ts";
import { DEFAULT_TRACES_SAMPLE_RATE } from "./shared/utils/sentry-sample-rate.ts";
import { SENTRY_TUNNEL_MAX_BYTES } from "./shared/utils/sentry-tunnel.ts";

applyWorkerEnv();

// Build options of the Sentry module: they upload the source maps, and never
// reach the runtime config, so the token stays out of the server bundle.
const sentryBuild = {
	authToken: process.env.SENTRY_AUTH_TOKEN,
	org: process.env.SENTRY_ORG,
	project: process.env.SENTRY_PROJECT,
};
const isStorybook = process.env.STORYBOOK === "true" || process.env.VITEST_STORYBOOK === "true";
// Opt-in: `MSW_ENABLED=true pnpm dev` answers the handlers of `app/msw/worker.ts` from the browser.
const isMsw = process.env.MSW_ENABLED === "true";
// Opt-in: only the deploy workflows keep the assets of past deploys, in a store
// they carry from one deploy to the next (see `skewProtection` below).
const bundleSkewAssets =
	isCloudflareBuild && isCI && process.env.SKEW_PROTECTION_BUNDLE_ASSETS === "true";

const { resolve } = createResolver(import.meta.url);

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
	// The dev validator of unhead is registered by `app/plugins/unhead-validate.client.ts`,
	// which sets the rules Nuxt's own injection cannot.
	unhead: { vite: { validate: false } },

	// Modules configuration
	modules: [
		"@vizejs/nuxt",
		"@nuxt/ui",
		"@nuxt/content",
		// Nuxt Studio works in development and production (Git publish needs prod).
		// Skip it in Vitest/Storybook: its Vite plugins break the rolldown-based
		// test environment. Studio editor chunks are also excluded from the PWA
		// precache in config/pwa.ts so multi-MB bundles don't fail the build.
		...(isTest || isStorybook || isCloudflareBuild ? [] : ["nuxt-studio"]),
		"@nuxt/image",
		"@nuxt/hints",
		"@nuxt/fonts",
		"@nuxt/a11y",
		"@nuxtjs/seo",
		"@dargmuesli/nuxt-cookie-control",
		"@vueuse/nuxt",
		"@vite-pwa/nuxt",
		"@nuxtjs/html-validator",
		"nuxt-i18n-micro",
		"@sentry/nuxt/module",
		"evlog/nuxt",
		"@nuxtjs/better-auth",
		"nuxt-vitalizer",
		"stale-dep/nuxt",
		"@nuxt/test-utils/module",
		"@redstardev/nuxt-msw",
		[
			"vite-doctor/nuxt",
			{
				extends: "auto",
			},
		],
	],
	vize: {
		// Vize alpha emits invalid CSS for some scoped Tailwind rules.
		compiler: process.env.VIZE_COMPILER === "1",
		lint: false,
	},

	// @redstardev/nuxt-msw. The module stays registered when off, so `defineNuxtMswWorkerOption`
	// still types; `enable` decides whether the worker starts. `testUtils` stays off: the Nuxt test
	// project runs in Chromium, where `msw/node` cannot load.
	msw: { enable: isMsw },

	// @nuxtjs/better-auth. Redirect targets are centralised here so route rules,
	// page meta, `useSignIn('social')` and `signOut()` all agree on where users
	// land, instead of each call site hardcoding its own path.
	auth: {
		redirects: {
			// Aliased to /oauth/login, which immediately hands off to Discord.
			login: "/login",
			// Signed-in users who open a guest-only route (the login hand-off).
			guest: "/app",
			// Fallback landing page after a completed sign-in, used when no safe
			// `?next=` is present and no explicit onSuccess/callbackURL is given.
			authenticated: "/app",
			logout: "/",
		},
		preserveRedirect: true,
		// The app has used `next` since before the module owned redirects; keeping
		// the module on the same key means a module-issued redirect to /login is
		// readable by the login page instead of being silently dropped.
		redirectQueryKey: "next",
	},

	content: {
		// A Worker has no SQLite file, so there the content is loaded into D1.
		...(isCloudflareBuild
			? {
					database: {
						bindingName: CLOUDFLARE_BINDINGS.contentDatabase,
						type: "d1" as const,
					},
				}
			: {}),
		// Use Node.js built-in sqlite (available in Node v22.5+) to avoid
		// requiring better-sqlite3 as an additional native dependency.
		experimental: {
			sqliteConnector: "native",
		},
	},

	studio: {
		repository: {
			provider: "github",
			owner: "wolfstar-project",
			repo: "wolfstar.rocks",
			branch: "main",
		},
	},

	$development: {
		site: {
			name: "WolfStar (Dev)",
			url: "http://localhost:3000",
		},
	},

	$test: {
		debug: {
			hydration: true,
		},
	},

	$production: {
		image: {
			// On a Worker, through the zone's image transformations. The Node build
			// of the browser tests resizes them itself.
			provider: isCloudflareBuild ? "cloudflare" : "ipx",
		},
		modules: ["nuxt-security"],
		sentry: {
			telemetry: false,
		},
		evlog: {
			sampling: {
				rates: {
					info: 10,
					debug: 0,
					error: 100,
				},
				keep: [{ status: 400 }, { duration: 1000 }],
			},
		},
	},

	devtools: {
		enabled: true,
	},

	app: {
		head: {
			link: [
				// Preconnect covers the DNS lookup too, so no dns-prefetch beside it.
				{ href: "https://cdn.discordapp.com", rel: "preconnect", crossorigin: "anonymous" },
				{ href: "https://cdn.wolfstar.rocks", rel: "preconnect", crossorigin: "anonymous" },
			],
			meta: [
				// Page transitions
				{
					"content": "RevealTrans(Duration=2.0,Transition=2)",
					"http-equiv": "Page-Enter",
				},
				{
					"content": "RevealTrans(Duration=3.0,Transition=12)",
					"http-equiv": "Page-Exit",
				},

				// Mobile specific (only keep if not in seo.meta)
				{ content: "True", name: "HandheldFriendly" },

				// Microsoft specific (only keep if not in seo.meta)
				{ content: "WolfStar", name: "application-name" },
				{
					content: "/mstile-144x144.png",
					name: "msapplication-TileImage",
				},

				// Distribution and audience (only keep if not in seo.meta)
				{ content: "all", name: "target" },
				{ content: "all", name: "audience" },
				{ content: "Worldwide", name: "coverage" },
				{ content: "Global", name: "distribution" },
				{ content: "safe for kids", name: "rating" },
			],
			templateParams: {
				separator: "·",
				siteName: "WolfStar",
			},
			titleTemplate: "%s %separator %siteName",
		},
	},

	css: ["~/assets/css/main.css"],

	// The newt/ui `index.ts` barrels would register each component twice (NUXT_B3011).
	components: [
		{ path: "~/components/islands", island: true },
		{ path: "~/components/global", global: true },
		{ path: "~/components", ignore: ["ui/**/index.ts"] },
	],

	site: {
		defaultLocale: "en-US",
		description:
			"WolfStar gives Discord moderation teams configurable AutoMod, searchable moderation and command history, and one dashboard for server settings.",
		indexable: true,
		name: "WolfStar",
	},

	colorMode: {
		preference: "system", // Default theme
		dataValue: "theme", // Activate data-theme in <html> tag
		classSuffix: "",
		fallback: "light",
		storageKey: "wolfstar-theme",
	},

	evlog: {
		env: {
			service: "wolfstar-dashboard",
		},
		include: ["/api/**"],
		exclude: ["/api/_nuxt_icon/**"],
		redact: {
			paths: [
				...(auditRedactPreset.paths ?? []),
				"user.email",
				"user.password",
				"user.accessToken",
				"user.refreshToken",
				"discord.botToken",
				"headers.authorization",
				"headers.cookie",
				"headers.set-cookie",
				"headers.x-api-key",
				"headers.x-auth-token",
				"headers.proxy-authorization",
			],
		},
	},

	ui: {
		experimental: {
			componentDetection: true,
		},
	},

	htmlValidator: {
		enabled: !isCI || (provider !== "cloudflare_workers" && !!process.env.VALIDATE_HTML),
		options: {
			rules: {
				"meta-refresh": "off",
				// Nuxt UI theme class merging produces duplicate utility classes
				"no-dup-class": "off",
				// NuxtUI components may render empty id attributes internally
				"attribute-allowed-values": "off",
				// NuxtUI UHeader hamburger button is icon-only
				"text-content": "off",
				// Reka UI/NuxtUI components use ARIA roles that have native equivalents
				"prefer-native-element": "off",
			},
		},
		failOnError: true,
	},

	// Runtime configuration. Every key is overridden at run time by the env var
	// named after its path (`NUXT_` + the path in SCREAMING_SNAKE_CASE, with
	// `public` included), on Node and on the Worker alike, so values are not read
	// from `process.env` here. Only a key whose variable has another name reads
	// it, and only as the default the build bakes in. Read the values with
	// `useRuntimeConfig()` where they are used, never at module scope.
	// Every key is declared with a schema (`config/runtime-config.ts`): its type,
	// its default, and whether the server can start without it. Its `NUXT_*`
	// variable is read as that type when the server starts, and a missing
	// required value or one of the wrong type stops it with `NUXT_E8014`, which
	// lists every problem at once.
	runtimeConfig: {
		// The bridge to the bot's own API, which the member's appeals go through:
		// the dashboard mints the session cookie the API reads, so the secret is
		// the bot's `OAUTH_SECRET` and the name its `OAUTH_COOKIE`.
		// `NUXT_BOT_API_OAUTH_SECRET`, `NUXT_BOT_API_OAUTH_COOKIE`.
		botApiOauthSecret: optionalString(),
		botApiOauthCookie: optionalString("WOLFSTAR_AUTH"),
		// Staryl's guild API, which holds the Social module: its root URL and the
		// secret the two share, Staryl's `GUILD_API_SECRET`. Without either, the
		// module's routes answer 503 and its page says so.
		// `NUXT_STARYL_API_SECRET`, `NUXT_STARYL_API_URL`.
		starylApiSecret: optionalString(),
		starylApiUrl: optionalString(),
		// Ring's API, which holds the experiments: its root URL and the token it
		// maps to WolfStar, Ring's `INTERNAL_API_WOLFSTAR_TOKEN`. Without either,
		// no experiment is on for any server and the settings behind one stay off.
		// `NUXT_RING_API_URL`, `NUXT_RING_API_TOKEN`.
		ringApiToken: optionalString(),
		ringApiUrl: optionalString(),
		discord: {
			// The channel of WolfStar's server whose posts the Home's WolfStar thread
			// shows. `NUXT_DISCORD_ANNOUNCEMENTS_CHANNEL_ID`.
			announcementsChannelId: optionalString("890648971712802906"),
			// Secrets: `NUXT_DISCORD_BOT_TOKEN`, `NUXT_DISCORD_CLIENT_SECRET`. Required:
			// without them the server does not start (`NUXT_E8014`).
			botToken: requiredString(),
			clientSecret: requiredString(),
			// Public: the deploy workflows and the beta Worker's `vars` name it
			// `NUXT_OAUTH_DISCORD_CLIENT_ID`. `NUXT_DISCORD_CLIENT_ID` at run time.
			// Required when the build had none.
			clientId: requiredStringWithBuildDefault(process.env.NUXT_OAUTH_DISCORD_CLIENT_ID),
		},
		public: {
			// `NUXT_PUBLIC_API_BASE_URL`.
			apiBaseUrl: optionalString(),
			// The same application id as `discord.clientId`. `NUXT_PUBLIC_CLIENT_ID`.
			clientId: requiredStringWithBuildDefault(process.env.NUXT_OAUTH_DISCORD_CLIENT_ID),
			// `NUXT_PUBLIC_ENVIRONMENT`, which the beta Worker sets to `beta`.
			environment: optionalString(process.env.NODE_ENV ?? "production"),
			// Declared so `NUXT_PUBLIC_SITE_URL` can override it at runtime: Nuxt only
			// applies env overrides to keys that already exist in runtimeConfig.
			// @nuxtjs/better-auth reads this first when resolving Better Auth's
			// `baseURL`, which is what OAuth callback URLs are built from — without it
			// the base URL is inferred per request and Discord callbacks drift between
			// the apex domain, deploy previews, and platform-generated hostnames.
			siteUrl: optionalString(),
			// The public key of the Turnstile widget of the verification page
			// (`/verify/<guild>`); empty when the site has no Turnstile set up.
			// `NUXT_PUBLIC_TURNSTILE_SITE_KEY`.
			turnstileSiteKey: optionalString(),
			sentry: {
				// `SENTRY_DSN` at build, `NUXT_PUBLIC_SENTRY_DSN` at run time.
				dsn: optionalString(process.env.SENTRY_DSN ?? ""),
				// `NUXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE`, from 0 to 1. Read it through
				// `parseTracesSampleRate()`: an env override can be any value.
				tracesSampleRate: optionalNumber(DEFAULT_TRACES_SAMPLE_RATE),
			},
		},
		// The secret the verification page checks a Turnstile token with
		// (`siteverify`). Server only: it never reaches the client, nor a log.
		// `NUXT_TURNSTILE_SECRET_KEY`.
		turnstileSecretKey: optionalString(),
		// Consumed by `server/auth.config.ts`. Cookie attributes are deliberately
		// absent: Better Auth owns them, and forcing `sameSite: "strict"` would drop
		// the OAuth state cookie on the cross-site redirect back from Discord.
		session: {
			// A whole number of seconds, 1 week. `NUXT_SESSION_MAX_AGE`.
			maxAge: optionalInteger(60 * 60 * 24 * 7),
			// Must differ per deployment that shares a cookie domain.
			// `NUXT_SESSION_COOKIE_NAME`.
			cookieName: optionalString("wolfstar-session"),
		},
	},

	routeRules: {
		// API routes — only cache public, non-authenticated proxy routes.
		// Broad ISR on /api/** is intentionally omitted: authenticated routes
		// (e.g. /api/users, /api/guilds/:id/settings) must never be cached
		// Globally, as that would serve one user's data to another.
		"/sitemap.xml": { prerender: true },
		"/": { appLayout: "default", prerender: true, robots: true },
		"/_og/d/**": getISRConfig(60 * 60 * 24), // 1 day
		"/api/auth/**": { isr: false, cache: false },
		// The Sentry tunnel takes the feedback images too, which the security module's
		// default limits (2 MB, 8 MB for an upload) refuse. Its handler checks the DSN and the size.
		"/api/monitoring": {
			security: {
				requestSizeLimiter: {
					maxRequestSizeInBytes: SENTRY_TUNNEL_MAX_BYTES,
					maxUploadFileRequestInBytes: SENTRY_TUNNEL_MAX_BYTES,
				},
				xssValidator: false,
			},
		},
		// No `max-age` rule on an authenticated route (`/api/users` had one): a rule's
		// headers reach error responses too, and a browser keeps a 409 or a 401 as long
		// as a success, so a tab that reloaded onto the new build was answered with
		// the old 409 from its own cache. The handlers set their own cache policy.

		"/oauth/**": {
			robots: "nosnippet,notranslate,noimageindex,noarchive,max-snippet:-1,max-image-preview:none,max-video-preview:-1",
			security: {
				headers: {
					contentSecurityPolicy: false,
					referrerPolicy: "strict-origin-when-cross-origin",
					xContentTypeOptions: "nosniff",
					xFrameOptions: "DENY",
				},
			},
		},
		"/oauth/callback": {
			// Discord returns through this route before the server middleware forwards
			// the OAuth response to Better Auth. A prerendered copy bypasses that
			// middleware and leaves the browser on the callback status page.
			prerender: false,
			robots: "nosnippet,notranslate,noimageindex,noarchive,max-snippet:-1,max-image-preview:none,max-video-preview:-1",
		},
		// Redirect-only OAuth entry point: its middleware immediately redirects to
		// Discord, so prerendering only produces an empty redirect stub that fails
		// html-validation (no <title>/<body>, missing lang). Never prerender it.
		// The page sends a signed-in visitor to /app with its own `guest-only`
		// middleware, not an `auth` rule: the module's rule throws when the
		// session cannot be read, which blanked the page.
		"/oauth/login": {
			prerender: false,
			robots: true,
		},
		// `/login` is an alias of `/oauth/login`, but route rules match on the
		// requested path, so the rule has to be repeated here.
		"/login": {
			prerender: false,
		},
		// The dashboard is one client-rendered page; the guild it shows is app
		// state, so nothing about it is prerenderable or worth indexing.
		"/app": {
			auth: { only: "user", redirectTo: "/login" },
			prerender: false,
			robots: false,
			ssr: false,
		},
		// Legacy entry points that forward into `/app`: sign-in gated, never indexed.
		"/guilds/**": { auth: { only: "user", redirectTo: "/login" }, robots: false },
		// The join guard's verification page: public, about one member, and
		// drawn in the browser from their session, so never prerendered or indexed.
		"/verify/**": { prerender: false, robots: false },
		"/privacy": { appLayout: "default", prerender: true, robots: true },
		// Deprecated: the page moved into `/app` (server list) and the preferences
		// dialog (theme/locale/motion). Kept as permanent redirects for old links.
		"/profile": { redirect: { to: "/app", status: 301 }, prerender: false, robots: false },
		"/account": { redirect: { to: "/app", status: 301 }, prerender: false, robots: false },
		"/starly": { appLayout: "default", robots: true },
		"/wolfstar-v7": { redirect: { status: 301, to: "/blog/wolfstar-v7" }, prerender: false },

		// Static pages
		// The beta bot's commands change with each image it runs, so its Worker
		// renders the page and keeps it an hour instead of freezing it at build
		// time.
		"/commands": isPrereleaseWorker
			? { appLayout: "default", robots: true, swr: 60 * 60 }
			: { appLayout: "default", prerender: true, robots: true },
		"/staryl": { appLayout: "default", prerender: true, robots: true },
		"/terms": { appLayout: "default", prerender: true, robots: true },
		"/wolfstar": { appLayout: "default", prerender: true, robots: true },
		// The page that lists the posts and the changelog is `/updates`. Posts keep
		// their addresses under `/blog/`, and the feed stays `/blog/rss.xml`.
		"/blog": { redirect: { status: 301, to: "/updates" }, prerender: false, robots: false },
		"/updates": { appLayout: "default", prerender: true, robots: true },
		"/blog/**": { appLayout: "default", prerender: true, robots: true },
		"/translation-status": { appLayout: "default", prerender: true, robots: true },
		// lunaria status.json — always revalidate so the app sees fresh progress
		"/lunaria/status.json": {
			headers: {
				"Cache-Control": "public, max-age=0, must-revalidate",
			},
		},
		"/changelog": { appLayout: "default", prerender: true, robots: true },
		// Every changelog entry had a page of its own until they moved onto
		// `/changelog`. These four are all the addresses that existed: a new entry
		// never gets one, so this list does not grow.
		"/changelog/better-auth-migration": {
			redirect: { status: 301, to: "/changelog#better-auth-migration" },
			prerender: false,
		},
		"/changelog/homepage-redesign": {
			redirect: { status: 301, to: "/changelog#homepage-redesign" },
			prerender: false,
		},
		"/changelog/oauth-session-fix": {
			redirect: { status: 301, to: "/changelog#oauth-session-fix" },
			prerender: false,
		},
		"/changelog/rocks-v2": {
			redirect: { status: 301, to: "/changelog#rocks-v2" },
			prerender: false,
		},
		// Nuxt Studio admin UI + auth callbacks — SSR-only, never index or prerender.
		"/_studio": { prerender: false, robots: false },
		"/_studio/**": { prerender: false, robots: false },
		"/__nuxt_studio/**": { prerender: false, robots: false },
	},

	sourcemap: {
		// Only a build that uploads the maps to Sentry makes them: without a token
		// the Sentry plugin is off, and with it the deletion of the maps after the
		// upload, so they would be served with the site.
		client: sentryBuild.authToken ? "hidden" : false,
		// Rollup collapsing the server maps is the other half of the bundling time
		// on Workers Builds, and nothing uploads them for the Worker.
		server: !isCloudflareBuild,
	},

	features: {
		inlineStyles: true,
	},

	// Nuxt 5 defaults (typedPages, routeTypedFetch, payloadExtraction: "client",
	// inlineErrorRendering, case-sensitive routing, …) come from
	// `compatibilityVersion: 5`; only flags it does not set, or that this
	// project must override, belong in `experimental` below.
	future: {
		compatibilityVersion: 5,
	},

	experimental: {
		clientNodeCompat: true,
		typescriptPlugin: true,
		checkOutdatedBuildInterval: 5 * 60 * 1000, // 5 minutes
		// Unknown paths 404 before the Vue app, plugins and middleware are created;
		// with inlineErrorRendering the branded error.vue still renders the page.
		early404: true,
		// Reject $fetch/useFetch calls to paths no server route answers.
		strictRouteTypes: true,
		// Registers page tools with browsers that ship WebMCP; a no-op elsewhere.
		webmcp: true,
	},

	compatibilityDate: "2025-09-20",

	// @storybook-vue/nuxt points `vue` at its full build, which imports the template
	// compiler. Without `runtimeCompiler`, a Nuxt 5 build swaps that compiler for
	// a mock, and Storybook's build fails on the missing `compile` export.
	vue: { runtimeCompiler: isStorybook },

	nitroLegacy: false,
	alias: {
		// YAML's default Node entry is CommonJS. Its ESM build also works in the server runner.
		yaml: resolve("./node_modules/yaml/browser/index.js"),
		// Nitro v3 resolves `@discordjs/rest` to its Node entry on a Workers build. That
		// entry sends requests through undici, whose TLS socket workerd does not
		// implement, so every call to Discord fails. The web entry uses `fetch`.
		// `scripts/check-worker-bundle.ts` fails the build in CI if the Node entry returns.
		...(isCloudflareBuild
			? { "@discordjs/rest": resolve("./node_modules/@discordjs/rest/dist/web.mjs") }
			: {}),
	},

	nitro: {
		experimental: {
			openAPI: true,
			// Worker database clients are resolved from the current request context.
			...(isCloudflareBuild ? { asyncContext: true } : {}),
		},
		openAPI: {
			meta: { title: "WolfStar Dashboard API", version: "1.0.0" },
			ui: { scalar: false, swagger: false },
		},
		...(isCloudflareBuild
			? { cloudflare: { deployConfig: true, nodeCompat: true, wrangler: WORKER } }
			: {}),
		// Nitro v3 runs the plugins one after another, waiting for each, and the
		// ones listed here come before every module's. The expected errors plugin
		// must set the level before evlog's own `error` hook emits the event.
		plugins: [
			resolve("./server/early-plugins/evlog-expected-errors.ts"),
			// Sentry's SDK for Workers, in place of the Node one that
			// `sentry.server.config.ts` sets up.
			...(isCloudflareBuild ? [resolve("./server/cloudflare/sentry.ts")] : []),
		],
		// The bot API only allows the production origin, so a browser on
		// localhost cannot call it directly. In development `$api` goes through
		// this same-origin path instead (see `app/plugins/api.ts`).
		devProxy: {
			"/__bot-api": {
				target: process.env.NUXT_PUBLIC_API_BASE_URL || "http://localhost:8282",
				changeOrigin: true,
			},
		},
		oxc: {
			transform: {
				target: "es2024",
			},
		},
		prerender: {
			crawlLinks: true,
			// Nuxt Content's database dumps are served on the Worker from the ASSETS
			// binding. The Nitro v3 build copies public assets after prerendering, so
			// a prerendered dump finds no `/dump.<collection>.sql` and fails the
			// build (nuxt/nuxt#37261). Content lists these routes itself, so a
			// `prerender: false` route rule does not skip them.
			ignore: ["/__nuxt_content/"],
		},
		publicAssets: [
			{
				dir: resolve("./public/avatars"),
				maxAge: 24 * 60 * 60 * 30, // 30 days
				baseURL: "/avatars",
			},
			// The worker file Storybook already holds, served at `/mockServiceWorker.js` only while MSW is on.
			...(isMsw ? [{ dir: resolve("./.storybook/.public"), baseURL: "/" }] : []),
		],
		rolldownConfig: {
			external: process.env.NITRO_PRESET !== "node-server" ? ["pg-native"] : undefined,
		},
		// Cached functions keep their entries in the KV storage everywhere: the
		// Worker's `cache` mount is Workers KV, and elsewhere the entries sit in
		// memory where `invalidateGuildCache()` and `invalidateCurrentUserCache()`
		// (server/utils/discord/cache.ts) can still remove them. Without a `cache`
		// mount Nitro would pick its own memory store, which nothing outside the
		// cached function can reach.
		cache: { driver: "kv" },
		kv: {
			"fetch-cache": {
				base: "./.cache/fetch",
				driver: "fsLite",
			},
			"wolfstar:ratelimiter": {
				base: "./.cache/ratelimiter",
				driver: "fsLite",
			},
			"wolfstar:auth-ratelimiter": {
				base: "./.cache/auth-ratelimiter",
				driver: "fsLite",
			},
		},
		// build:test must set TEST=1: nuxi build forces NODE_ENV=production before
		// config load, so NODE_ENV=test alone never makes std-env isTest (or this
		// replace) true in Playwright bundles. Prefer isTest so VITEST-only
		// runners (CI `vp test`) still get a true replace without waiting on NODE_ENV.
		replace: {
			// Nitro v3 takes the replacement as source text.
			"import.meta.test": JSON.stringify(isTest),
		},
	},

	vite: {
		// Do NOT define import.meta.test here: Nuxt's schema already defines it
		// from nuxt.options.test (Boolean(std-env isTest) by default, and forced
		// true by @nuxt/test-utils in the Vitest environment). A user-level define
		// overrides that and, in CI, bakes in "false" because this config is
		// evaluated before Vitest sets NODE_ENV=test — breaking mountSuspended's
		// import.meta.test-gated SingleRenderer branch in nuxt-root.vue.
		css: {
			transformer: "lightningcss",
		},
		optimizeDeps: {
			include: [
				"@discordjs/core/http-only",
				"@discordjs/rest",
				"@sapphire/async-queue",
				"@sapphire/bitfield",
				"@sapphire/snowflake",
				"@sapphire/time-utilities",
				"@sapphire/utilities",
				"@sapphire/utilities/cast",
				"@sapphire/utilities/isNullish",
				"@sapphire/utilities/objectValues",
				"@sapphire/utilities/objectKeys",
				"@sapphire/utilities/objectToTuples",
				"@sentry/nuxt",
				"@sentry/vue",
				"@tiptap/core",
				"@tiptap/extension-drag-handle-vue-3",
				"@tiptap/extension-horizontal-rule",
				"@tiptap/extension-image",
				"@tiptap/extension-mention",
				"@tiptap/extension-placeholder",
				"@tiptap/markdown",
				"@tiptap/pm/state",
				"@tiptap/starter-kit",
				"@tiptap/suggestion",
				"@tiptap/vue-3",
				"@tiptap/vue-3/menus",
				"@vue/devtools-kit",
				"@vueuse/integrations/useFuse",
				"@vueuse/shared",
				"deepmerge",
				"discord-api-types/v10",
				"motion-v",
				"ohash/utils",
				"reka-ui",
				"reka-ui/namespaced",
				"std-env",
				"tailwind-variants",
				"tailwindcss/colors",
				"ufo",
				"vaul-vue",
				"valibot",
			],
		},
		ssr: {
			// Vite SSR prebundling yields a broken CJS interop stub of
			// discord-api-types (enum named exports become undefined). Keep it
			// external so Node loads the real package. The client optimizer keeps
			// prebundling discord-api-types/v10 (see include above); excluding it
			// there breaks browser-mode Vitest with raw CJS served to chromium.
			external: ["discord-api-types"],
		},
		experimental: {
			bundledDev: false,
		},
	},

	typescript: {
		tsConfig: {
			compilerOptions: {
				noUnusedLocals: true,
				allowImportingTsExtensions: true,
			},
			exclude: ["../service-worker"],
			include: ["../test/unit/app/**/*.ts"],
		},
		sharedTsConfig: {
			// Typed $fetch (routeTypedFetch) pulls server handlers into this
			// project, so it needs @nuxt/content's collection augmentations too.
			include: ["../test/unit/shared/**/*.ts", "./content/types.d.ts"],
		},
		// Nuxt 5 writes the server project itself, without the collection
		// augmentations that `queryCollection()` in server routes needs.
		serverTsConfig: {
			include: ["./content/types.d.ts"],
		},
		nodeTsConfig: {
			compilerOptions: {
				allowImportingTsExtensions: true,
				paths: {
					"~~/*": ["../*"],
					"~/*": ["../app/*"],
					"#server/*": ["../server/*"],
					"#shared/*": ["../shared/*"],
				},
			},
			include: ["../test/e2e/**/*.ts"],
		},
	},

	fonts: {
		providers: {
			fontshare: false,
		},
		experimental: {
			disableLocalFallbacks: true,
		},
		families: [
			{
				display: "swap",
				global: true,
				name: "Geist",
				provider: "local",
				weights: [400, 500, 600, 700],
			},
			{
				display: "swap",
				global: true,
				name: "Geist Mono",
				provider: "local",
				weights: [400, 500, 600, 700],
			},
			{
				name: "Whitney",
				provider: "local",
				weights: [400, 500, 600, 700],
				display: "swap",
			},
			// Display name styles (`AppDisplayName`): the open-source typefaces
			// Discord's name fonts come from, one weight each as Discord ships
			// them. Self-hosted at build time and only fetched by a page that
			// draws a name in one of them.
			{ display: "swap", name: "Bangers", provider: "google", weights: [400] },
			{ display: "swap", name: "BioRhyme", provider: "google", weights: [400] },
			{ display: "swap", name: "Cherry Bomb One", provider: "google", weights: [400] },
			{ display: "swap", name: "Chicle", provider: "google", weights: [400] },
			{ display: "swap", name: "MuseoModerno", provider: "google", weights: [500] },
			{ display: "swap", name: "Pirata One", provider: "google", weights: [400] },
			{ display: "swap", name: "Pixelify Sans", provider: "google", weights: [400] },
			{ display: "swap", name: "Grenze Gotisch", provider: "google", weights: [400] },
			{ display: "swap", name: "Zilla Slab", provider: "google", weights: [600] },
			{ display: "swap", name: "Playpen Sans", provider: "google", weights: [700] },
			{ display: "swap", name: "Orbitron", provider: "google", weights: [700] },
			{ display: "swap", name: "New Rocker", provider: "google", weights: [400] },
			{ display: "swap", name: "Kalam", provider: "google", weights: [700] },
		],
	},

	icon: {
		clientBundle: {
			includeCustomCollections: true,
			// App Launcher fixtures pass icon names dynamically from .ts data
			// (app/utils/constants.ts), which the default scan globs
			// (vue/jsx/tsx/md/mdc/mdx/yml/yaml) miss — include .ts so those
			// icons stay in the client bundle instead of falling back to
			// runtime fetches.
			scan: {
				globInclude: ["**/*.{vue,jsx,tsx,md,mdc,mdx,yml,yaml,ts}"],
			},
		},
		customCollections: [
			{
				dir: resolve("./app/assets/icons"),
				prefix: "custom",
			},
			{
				dir: resolve("./app/assets/icons/discord"),
				prefix: "discord",
			},
		],
		provider: "iconify",
	},

	image: {
		domains: [
			"cdn.discordapp.com",
			"media.discordapp.net",
			"cdn.wolfstar.rocks",
			// Blog authors' avatars, from their GitHub accounts.
			"avatars.githubusercontent.com",
			"github.com",
		],
		format: ["webp", "jpeg", "jpg", "png", "svg"],
	},

	ogImage: {
		enabled: !isStorybook,
		security: {
			// The module's 15 s unless the build asks for more: on a machine with
			// little memory the prerender swaps, and each render waits on the
			// garbage collector far longer than it draws.
			renderTimeout: Number(process.env.OG_IMAGE_RENDER_TIMEOUT) || undefined,
			// Signing keys come from Nuxt's `appSecret` (NUXT_APP_SECRET); strict mode needs it set.
			strict: !!process.env.NUXT_APP_SECRET,
			// HMAC signing is sufficient; origin pinning blocks localhost e2e runs
			// and adds no meaningful security on top of signed URLs.
			restrictRuntimeImagesToOrigin: false,
		},
	},

	// The visitor's cookie choice; the banner and the dialog are app/components/consent/.
	cookieControl,

	skewProtection: {
		// Storybook's Nuxt build turns `experimental.appManifest` off, which the module
		// refuses to run without; there is no deploy to skew against there anyway.
		enabled: !isStorybook,
		// Every build keeps its versions on disk. The deploy workflows carry this
		// directory from one deploy to the next in the GitHub Actions cache: the
		// module's KV store ran two `wrangler` processes for each asset it read, and a
		// deploy spent 40 minutes restoring the past releases' 3,400 assets.
		storage: {
			base: "./.cache/skew-protection",
			// nuxt-skew-protection imports `unstorage/drivers/${driver}` verbatim,
			// so this must be the kebab-case file name (fs-lite.mjs), unlike the
			// Nitro storage mounts above where "fsLite" is a registered driver name.
			driver: "fs-lite",
		},
		updateStrategy: "polling",
		// @nuxtjs/seo hands the module `cookie: false` as its default, which drops the
		// version cookie and with it the 409 that the wrapped API handlers send to a
		// browser running an older build. These are the module's own cookie defaults
		// (`__nkpv`, 7 days); `resolveSkewCookie()` mirrors them on the client.
		cookie: { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 7 },
		// Keep the persistent-previous-build-assets feature off: with storage now
		// always configured, the module's default (true) runs augmentBuildMetadata,
		// which rewrites _nuxt/builds/meta/<buildId>.json after the build but only
		// patches the Nitro server's embedded size/etag for latest.json. The node
		// preview server then serves the app manifest with stale content-length,
		// and clients fail with NUXT_E5004/NUXT_E5002 on client-side navigation.
		// A Worker serves those files from its asset binding as they are, so there
		// the assets of past deploys are kept, for clients still on them, by the
		// deploy workflows, which set SKEW_PROTECTION_BUNDLE_ASSETS and restore the
		// store first; without it the build keeps no past assets.
		bundleAssets: bundleSkewAssets,
	},

	// PWA configuration
	pwa,

	security: {
		headers: {
			contentSecurityPolicy: {
				"base-uri": ["'self'"],
				"child-src": ["'self'", "blob:"],
				"connect-src": [
					"'self'",
					"wss:",
					"ws:",
					"https://cdn.wolfstar.rocks",
					"https://cdn.discordapp.com",
					"https://media.discordapp.net",
					"https://discord.com",
					"https://api.iconify.design",
					"https://wolfstar.rocks", // Better Auth's client calls the configured site URL directly (e.g. /api/auth/get-session), not just relative paths
					"https://*.wolfstar.rocks",
					"https://*.ingest.us.sentry.io",
					"https://*.sentry.io",
					// DevTools fetches the source maps of Sentry's Replay script from the CDN (`replay.min.js.map`)
					"https://browser.sentry-cdn.com",
				],
				"default-src": ["'self'"],
				"font-src": ["'self'", "data:"],
				"form-action": ["'none'"],
				"frame-ancestors": ["'none'"],
				"frame-src": ["https:"],
				"img-src": [
					"'self'",
					"https:",
					"http:",
					"data:",
					"blob:",
					"https://cdn.wolfstar.rocks",
					"https://cdn.discordapp.com",
					"https://media.discordapp.net",
				],
				"manifest-src": ["'self'"],
				"media-src": [
					"'self'",
					"https:",
					"http:",
					"https://cdn.wolfstar.rocks",
					"https://cdn.discordapp.com",
					"https://media.discordapp.net",
				],
				"object-src": ["'none'"],
				"script-src": [
					"'self'",
					"'unsafe-inline'",
					"'wasm-unsafe-eval'",
					"blob:",
					"https://beta.wolfstar.rocks",
					"https://wolfstar.rocks",
					// Allow Sentry's runtime assets when Replay is enabled via CDN
					"https://browser.sentry-cdn.com",
					// Cloudflare Turnstile, loaded by the verification page only
					// (`/verify/<guild>`); its widget is an iframe of the same origin,
					// which `frame-src: https:` already allows.
					"https://challenges.cloudflare.com",
				],
				"script-src-attr": ["'self'", "'unsafe-inline'"],
				"style-src": [
					"'self'",
					"'unsafe-inline'",
					"https:",
					"https://cdn.wolfstar.rocks",
					"https://rsms.me/inter/inter.css",
				],
				"upgrade-insecure-requests": true,
				"worker-src": [
					"'self'",
					"blob:",
					"https://beta.wolfstar.rocks",
					"https://wolfstar.rocks",
				],
			},
			crossOriginEmbedderPolicy: false,
			permissionsPolicy: {
				fullscreen: "*",
			},
		},
		rateLimiter: false,
		sri: false,
		ssg: {
			hashScripts: false,
		},
	},

	sentry: {
		...sentryBuild,
		// Strips the SDK's debug logging from the bundles. Replay stays
		// untouched on purpose: sentry.client.config.ts lazy-loads it.
		bundleSizeOptimizations: { excludeDebugStatements: true },
		sourcemaps: {
			// Without a token nothing is uploaded, yet the plugins still regenerate
			// every chunk's source map to inject debug ids: that was most of the
			// server bundling time, enough to time out a Workers build.
			upload: Boolean(sentryBuild.authToken),
			injectDebugIds: Boolean(sentryBuild.authToken),
			filesToDeleteAfterUpload: [".*/**/public/**/*.map", ".output/**/public/**/*.map"],
		},
	},

	seo: {
		meta: {
			appleMobileWebAppStatusBarStyle: "black",
			applicationName: "WolfStar",
			author: "WolfStar Project, contact@wolfstar.rocks",
			colorScheme: "dark light",
			mobileWebAppCapable: "yes",
			msapplicationConfig: "/browserconfig.xml",
			ogDescription:
				"WolfStar gives Discord moderation teams configurable AutoMod, searchable moderation and command history, and one dashboard for server settings.",
			ogLocale: "en",
			ogTitle: "WolfStar",
			themeColor: [
				{ content: "#121212", media: "(prefers-color-scheme: dark)" },
				{ content: "#ffffff", media: "(prefers-color-scheme: light)" },
			],
		},
	},

	robots: {
		// The tag value every indexable page renders; the robots module owns it, so
		// it is not repeated in `seo.meta` (nuxt-seo-utils flags that as a conflict).
		robotsEnabledValue: "archive,follow,imageindex,index,odp,snippet,translate",
	},

	sitemap: {
		exclude: [
			"/app",
			"/profile",
			"/account",
			"/oauth/guild",
			"/oauth/callback",
			"/guilds/[...id]",
		],
		zeroRuntime: true,
	},

	vitalizer: {
		disablePrefetchLinks: true,
		disablePreloadLinks: true,
	},

	i18n: {
		locales: currentLocales,
		// Expanded from base `en` via countryLocaleVariants
		defaultLocale: "en-US",
		fallbackLocale: FALLBACK_LOCALE,
		strategy: "no_prefix",
		// The locale is chosen explicitly (profile page / user menu) and persisted in
		// `wolfstar-settings`; there is no locale prefix to redirect to, so neither
		// Accept-Language sniffing nor the redirect middleware has anything to do.
		autoDetectLanguage: false,
		redirects: false,
		// Lets SSR render the visitor's locale on a return visit instead of always
		// starting from `defaultLocale` and re-rendering after hydration.
		localeCookie: "wolfstar-locale",
		// Generated by `modules/i18n-locale-bundles.ts`: one placeholder-free
		// `{locale}.json` per locale, merged from the per-feature sources in
		// `i18n/locales/`. Pointing the module at the sources instead would both
		// break its one-file-per-locale layout and ship untranslated `""`
		// placeholders, which render verbatim instead of falling back to en-US.
		translationDir: LOCALE_BUNDLES_DIR,
		// All messages are global; there are no `pages/{route}/{locale}.json` files,
		// so this keeps the module from generating and requesting an empty matrix.
		disablePageLocales: true,
		// hreflang/canonical/og are owned by @nuxtjs/seo, and `no_prefix` gives every
		// locale the same URL anyway — a second source of those tags would duplicate
		// them. `<html lang>`/`dir` are set from the active locale in `app/app.vue`.
		meta: false,
		datetimeFormats,
		numberFormats,
		// `plural` is deliberately absent: the module stringifies whatever function
		// this option holds, and the Nuxt build @nuxt/test-utils runs for Vitest
		// hands module options a cloned config whose functions stringify to
		// `[native code]`, producing an unparseable `#build/i18n.plural.mjs`.
		// `modules/i18n-plural.ts` writes that template from `config/i18n-plural.ts`
		// instead, which behaves the same in dev, build and test.
	},
});

interface ISRConfigOptions {
	fallback?: "html" | "json";
	allowQuery?: string[];
	passQuery?: boolean;
}
function getISRConfig(expirationSeconds: number, options: ISRConfigOptions = {}) {
	const extraISR = {
		...(options.passQuery ? { passQuery: true } : {}),
		...(options.allowQuery ? { allowQuery: options.allowQuery } : {}),
	};
	if (options.fallback) {
		return {
			isr: {
				expiration: expirationSeconds,
				fallback:
					options.fallback === "html"
						? "spa.prerender-fallback.html"
						: "payload-fallback.json",
				initialHeaders:
					options.fallback === "json" ? { "content-type": "application/json" } : {},
				...extraISR,
			} as { expiration: number },
		};
	}
	return {
		isr: {
			expiration: expirationSeconds,
			...extraISR,
		},
	};
}

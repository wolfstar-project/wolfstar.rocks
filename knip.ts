import type { KnipConfig } from "knip";

const config: KnipConfig = {
	/** Knip 6.38 needs the `test/nuxt/setup.ts` entry and `ohash/*`; 6.45 reports them as redundant. Hints stay warnings until the bump lands, then re-enable. */
	treatConfigHintsAsErrors: false,
	workspaces: {
		".": {
			entry: [
				"service-worker/sw.ts",
				/** Loaded by path on a Worker: Nitro's `plugins` and `modules/cache.ts` */
				"server/cloudflare/sentry.ts",
				"server/early-plugins/*.ts",
				"shared/utils/storage/cloudflare-kv-fallback.ts",
				"taze.config.ts",
				"modules/**/*.ts",
				".lighthouserc.cjs",
				"lighthouse-setup.cjs",
				"scripts/**/*.ts",
				"scripts/export-openapi.mjs",
				"test/openapi/contracts.test.mjs",
				/** Lunaria entrypoint: lunaria/lunaria.ts is already discovered via
				 * vite.config.ts build:lunaria, and lunaria.config.ts is also read
				 * externally by the lunariajs/action GitHub Action. */
				"lunaria.config.ts",
				/** Vitest setupFiles for the nuxt project; knip cannot see through the
				 * defineVitestProject() factory in vite.config.ts. */
				"test/nuxt/setup.ts",
				/** Loaded by @nuxt/content at build time, not imported directly */
				"content.config.ts",
				/** MDC components rendered from Markdown (e.g. ::card, ::note), so usage isn't statically visible */
				"app/components/content/**/*.vue",
				/** Loaded by @nuxtjs/better-auth via #auth/server and #auth/client virtual aliases */
				"app/auth.config.ts",
				"server/auth.config.ts",
				/** Ambient H3EventContext augmentation, never imported directly */
				"shared/types/auth.d.ts",
				/** Nuxt 5 declares the server auto-imports here; knip's Nuxt plugin still
				 * reads only Nuxt 4's `.nuxt/types/nitro-imports.d.ts`. */
				".nuxt/types/server-imports.d.ts",
			],
			project: [
				/** css/mdx/prisma are handled by registered compilers, so include them here */
				"**/*.{ts,vue,cjs,mjs,css,mdx,prisma}",
				"!test/fixtures/**",
				"!test/test-utils/**",
				"!test/e2e/helpers/**",
				"!.agents/**",
				"!.skills/**",
				"!.agent/**",
				"!.claude/**",
				/** Emitted by `prisma contract emit`; its exports are the framework's */
				"!server/database/generated/**",
			],
			msw: {
				entry: [".storybook/.public/mockServiceWorker.js", "app/msw/worker.ts"],
			},
			/** The bot's repository (git submodule): only its contract is read, and its
			 * own test and config files must not be picked up as entries of this app. */
			// newt/ui components are copied whole from its registry, including the
			// parts and variants this app does not use yet.
			ignore: ["vendor/**", "app/components/ui/**", "server/database/typed-json/**"],
			ignoreDependencies: [
				/** Nuxt 4.7 no longer installs DevTools; `devtools.enabled` in nuxt.config.ts loads it */
				"@nuxt/devtools",
				/** Nuxt's Nitro v3 integration, which `.nuxt/types/server-imports.d.ts` names */
				"@nuxt/nitro-v3-server",
				/** Modules whose server auto-imports `.nuxt/types/server-imports.d.ts` names */
				"@nuxtjs/mdc",
				"@nuxtjs/sitemap",
				"nuxt-ai-ready",
				"@iconify-json/*",
				"@commitlint/cli",
				"puppeteer",
				"vue-tsc",
				"cz-conventional-changelog",
				"tailwind-variants",

				/** Framework-provided: re-exported or bundled by Nuxt/Nitro/Vite */
				"ufo",
				"ohash/*",
				"scule",

				/** Transitive deps used directly but provided by parent packages */
				"deepmerge",
				/** Modules @nuxtjs/seo installs and configures */
				"nuxt-site-config",
				"@nuxtjs/robots",
				"nuxt-skew-protection",
				"@discordjs/rest",
				"@sapphire/async-queue",

				/** Provides the tsgolint binary for oxlint's opt-in type-aware pass (`vp lint --type-aware`), not imported directly */
				"oxlint-tsgolint",

				/** Used in the app but not imported directly */
				"@nuxt/icon",

				/** Used in the test */
				"axe-core",

				/** Used for cli */
				"@shelve/cli",
			],
			ignoreUnresolved: [
				/** Since @nuxtjs/better-auth 0.1.x this is an ambient `declare module` in
				 * .nuxt/types/*.d.ts rather than a tsconfig path alias, so knip's resolver
				 * cannot follow it. Type-only imports resolve fine under tsc. */
				"#nuxt-better-auth",
			],
			ignoreFiles: [
				"**/*.unused.*",
				"shared/utils/index.ts" /* Used for type exports only, not imported directly */,
			],
			ignoreMembers: [
				/** Enum members in app/utils/constants.ts used as color values at runtime */
				"Secondary",
				"Amber",
				"Amber300",
				"DeepOrange",
				"LightBlue",
				"Orange",
				"Red",
				"Red300",
				"Yellow",
				"Yellow300",
			],
		},
	},
};

export default config;

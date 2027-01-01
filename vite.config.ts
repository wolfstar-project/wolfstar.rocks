import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { defineVitestProject } from "@nuxt/test-utils/config";
import { defineConfig } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";
import baseline from "./oxlint-baseline.ts";

const rootDir = import.meta.dirname;

// Nuxt starts in a `beforeAll`, and the first spec of a run pays for a cold transform of the
// whole app. On a CI runner that takes about 10 seconds, the default limit of a hook.
const NUXT_HOOK_TIMEOUT = 60_000;

/** Every package that re-exports h3's helpers to server code. */
const H3_MODULES = ["h3", "nitro/h3", "nuxt/server", "nitropack/runtime"];

/** h3 v1 helpers that h3 v2 marks `@deprecated`, grouped by their replacement. */
const H3_V1_HELPERS: ReadonlyArray<{ names: Array<string>; use: string }> = [
	{
		names: ["setResponseStatus", "getResponseStatus", "getResponseStatusText"],
		use: "Set `event.res.status` / `event.res.statusText`, or return `new Response(body, { status })`.",
	},
	{
		names: [
			"setResponseHeader",
			"setResponseHeaders",
			"setHeader",
			"setHeaders",
			"appendResponseHeader",
			"appendHeader",
			"defaultContentType",
		],
		use: "Call `event.res.headers.set(name, value)` / `.append(name, value)`, or return `new Response(body, { headers })`.",
	},
	{
		names: ["getRequestHeader", "getRequestHeaders", "getHeader", "getHeaders"],
		use: "Read `event.req.headers.get(name)`.",
	},
	{
		names: ["getMethod", "getRequestPath"],
		use: "Read `event.req.method` / `event.url.pathname`.",
	},
	{
		names: [
			"readRawBody",
			"readFormData",
			"readFormDataBody",
			"readMultipartFormData",
			"getBodyStream",
			"getRequestWebStream",
		],
		use: "Read the body from `event.req` (`.text()`, `.arrayBuffer()`, `.formData()`, `.body`).",
	},
	{
		names: ["sendRedirect"],
		use: "Return `redirect(location, status)`.",
	},
	{
		names: ["sendNoContent"],
		use: "Return `noContent(status)`.",
	},
	{
		names: [
			"sendStream",
			"sendIterable",
			"sendWebResponse",
			"sendProxy",
			"createEventStream",
			"toWebHandler",
		],
		use: "Return the stream, iterable or `Response` itself (`iterable()`, `proxy()`, `new EventStream(event)`).",
	},
];

const H3_V1_HELPER_PATTERNS = H3_V1_HELPERS.map(({ names, use }) => ({
	group: H3_MODULES,
	importNames: names,
	message: `h3 v1 helper, deprecated in h3 v2 and Nitro v3. ${use}`,
}));

const AGENT_TOOLING_DIRS = [".claude/", ".agents/", ".agent/", ".skills/", ".skilld/"];

function isAgentToolingPath(file: string) {
	return AGENT_TOOLING_DIRS.some((dir) => file.startsWith(dir) || file.includes(`/${dir}`));
}

export default defineConfig({
	run: {
		tasks: {
			"lint": {
				command: "vp lint && vp fmt --check",
			},
			"lint:type-aware": {
				// tsgolint (typescript-go) doesn't resolve `.vue` module imports, so
				// `--type-check` floods the run with false TS2307 "cannot find module"
				// errors on every `.vue` import; `--type-aware` alone stays useful.
				command: "vp lint --type-aware",
			},
			"knip": {
				command: "knip && knip --production --exclude dependencies",
			},
			"zizmor": {
				command: "zizmor --pedantic .",
			},
			"zizmor:fix": {
				command: "zizmor --pedantic --fix .",
			},
			"i18n:check": {
				command: "node scripts/compare-translations.ts",
				// Off because the script rewrites locale files (never cacheable), and
				// caching triggers a vp spawn failure on the CI arm runner.
				// See https://github.com/voidzero-dev/vite-task/issues/506
				cache: false,
			},
			"i18n:report": {
				command: "node scripts/find-invalid-translations.ts",
			},
			"i18n:schema": {
				// Format after generate so CI `git diff` matches oxfmt tab output
				// (JSON.stringify alone emits 2-space indent).
				command:
					"node scripts/generate-i18n-schema.ts && vp fmt i18n/schema.json i18n/schemas",
				// Off: script rewrites schema.json (same rationale as i18n:check).
				cache: false,
			},
			"build:lunaria": {
				command: "node ./lunaria/lunaria.ts",
			},
		},
	},
	lint: {
		extends: [cloudflare],
		// Keep type-aware lint opt-in; generated application types need preparation.
		// The preset turns on `typeCheck`, which needs `typeAware`: `vp run typecheck` checks the types.
		options: { typeAware: false, typeCheck: false, reportUnusedDisableDirectives: "off" },
		env: cloudflare.env,
		plugins: [...(cloudflare.plugins ?? []), "vue"],
		jsPlugins: ["@e18e/eslint-plugin", "eslint-plugin-regexp"],
		categories: {
			correctness: "error",
			suspicious: "warn",
			perf: "warn",
		},
		rules: {
			// React compiler rules misread Vue composables and refs.
			"react/rules-of-hooks": "off",
			"react/immutability": "off",
			"react/globals": "off",
			"react/purity": "off",

			"accessor-pairs": [
				"error",
				{
					enforceForClassMembers: true,
					setWithoutGet: true,
				},
			],
			"eqeqeq": ["warn", "always", { null: "ignore" }],
			"new-cap": [
				"error",
				{
					capIsNew: false,
					newIsCap: true,
					properties: true,
				},
			],
			"oxc/no-map-spread": ["error", { ignoreArgs: true }],
			"e18e/prefer-array-from-map": "error",
			"e18e/prefer-timer-args": "error",
			"e18e/prefer-date-now": "error",
			"e18e/prefer-regex-test": "error",
			"e18e/prefer-array-some": "error",
			"no-cond-assign": ["error", "always"],
			"no-console": "warn",
			// Framework, library and tagged-union names that start with an underscore.
			"no-underscore-dangle": [
				"warn",
				{
					allow: [
						"__vtCallCount",
						"__wolfstarMswServer",
						"__WB_MANIFEST",
						"_asyncData",
						"_asyncDataPromises",
						"_codes",
						"_counter",
						"_data",
						"_prefix",
						"_prepare",
						"_raw",
						"_tag",
						"_useDashboard",
						"_useGuildData",
					],
				},
			],
			// Vue composables are not React hooks, and Nuxt calls some of them behind a condition.
			"react/hooks": "off",
			"react/capitalized-calls": "off",
			// A stylesheet is imported for its side effect.
			"import/no-unassigned-import": [
				"warn",
				{
					allow: [
						"**/*.css",
						"dotenv/config",
						"axe-core",
						"./setup-common",
						"#server/plugins/**",
					],
				},
			],
			// The last `then` of a chain has nothing to hand on.
			"promise/always-return": ["warn", { ignoreLastCallback: true }],
			// Worker `postMessage` has no target origin.
			"unicorn/require-post-message-target-origin": "off",
			"no-debugger": "warn",
			"no-empty": [
				"error",
				{
					allowEmptyCatch: true,
				},
			],
			"no-labels": [
				"error",
				{
					allowLoop: false,
					allowSwitch: false,
				},
			],
			"no-redeclare": [
				"error",
				{
					builtinGlobals: false,
				},
			],
			"no-restricted-globals": [
				"error",
				{
					message: "Use `globalThis` instead.",
					name: "global",
				},
				{
					message: "Use `globalThis` instead.",
					name: "self",
				},
			],
			"no-shadow": "off",
			"no-self-assign": [
				"error",
				{
					props: true,
				},
			],
			"no-unneeded-ternary": [
				"error",
				{
					defaultAssignment: false,
				},
			],
			"no-unused-expressions": [
				"error",
				{
					allowShortCircuit: true,
					allowTaggedTemplates: true,
					allowTernary: true,
				},
			],
			"no-unused-vars": [
				"error",
				{
					args: "none",
					caughtErrors: "none",
					ignoreRestSiblings: true,
					vars: "all",
				},
			],
			"prefer-const": [
				"error",
				{
					destructuring: "all",
					ignoreReadBeforeAssign: true,
				},
			],
			"unicode-bom": ["error", "never"],
			"use-isnan": [
				"error",
				{
					enforceForIndexOf: true,
					enforceForSwitchCase: true,
				},
			],
			"valid-typeof": [
				"error",
				{
					requireStringLiterals: true,
				},
			],
			"yoda": ["error", "never"],
			"unicorn/no-nested-ternary": "off",
			"unicorn/consistent-empty-array-spread": "error",
			"unicorn/error-message": "error",
			"unicorn/escape-case": "error",
			"unicorn/new-for-builtins": "error",
			"unicorn/no-instanceof-builtins": "error",
			"unicorn/no-new-array": "error",
			"unicorn/no-new-buffer": "error",
			"unicorn/number-literal-case": "error",
			"unicorn/prefer-dom-node-text-content": "error",
			"unicorn/prefer-includes": "error",
			"unicorn/prefer-node-protocol": "error",
			"unicorn/prefer-number-properties": "error",
			"unicorn/prefer-string-starts-ends-with": "error",
			"unicorn/prefer-type-error": "error",
			"unicorn/throw-new-error": "error",
			"unicorn/no-await-expression-member": "off",
			"unicorn/prefer-global-this": "off",
			"unicorn/consistent-function-scoping": "off",
			"unicorn/no-null": "off",
			"no-await-in-loop": "off",
			"regexp/confusing-quantifier": "warn",
			"regexp/control-character-escape": "error",
			"regexp/match-any": "error",
			"regexp/negation": "error",
			"regexp/no-contradiction-with-assertion": "error",
			"regexp/no-dupe-characters-character-class": "error",
			"regexp/no-dupe-disjunctions": "error",
			"regexp/no-empty-alternative": "warn",
			"regexp/no-empty-capturing-group": "error",
			"regexp/no-empty-character-class": "error",
			"regexp/no-empty-group": "error",
			"regexp/no-empty-lookarounds-assertion": "error",
			"regexp/no-empty-string-literal": "error",
			"regexp/no-escape-backspace": "error",
			"regexp/no-extra-lookaround-assertions": "error",
			"regexp/no-invalid-regexp": "error",
			"regexp/no-invisible-character": "error",
			"regexp/no-lazy-ends": "warn",
			"regexp/no-legacy-features": "error",
			"regexp/no-misleading-capturing-group": "error",
			"regexp/no-misleading-unicode-character": "error",
			"regexp/no-missing-g-flag": "error",
			"regexp/no-non-standard-flag": "error",
			"regexp/no-obscure-range": "error",
			"regexp/no-optional-assertion": "error",
			"regexp/no-potentially-useless-backreference": "warn",
			"regexp/no-super-linear-backtracking": "error",
			"regexp/no-trivially-nested-assertion": "error",
			"regexp/no-trivially-nested-quantifier": "error",
			"regexp/no-unused-capturing-group": "error",
			"regexp/no-useless-assertions": "error",
			"regexp/no-useless-backreference": "error",
			"regexp/no-useless-character-class": "error",
			"regexp/no-useless-dollar-replacements": "error",
			"regexp/no-useless-escape": "error",
			"regexp/no-useless-flag": "warn",
			"regexp/no-useless-lazy": "error",
			"regexp/no-useless-non-capturing-group": "error",
			"regexp/no-useless-quantifier": "error",
			"regexp/no-useless-range": "error",
			"regexp/no-useless-set-operand": "error",
			"regexp/no-useless-string-literal": "error",
			"regexp/no-useless-two-nums-quantifier": "error",
			"regexp/no-zero-quantifier": "error",
			"regexp/optimal-lookaround-quantifier": "warn",
			"regexp/optimal-quantifier-concatenation": "error",
			"regexp/prefer-character-class": "error",
			"regexp/prefer-d": "error",
			"regexp/prefer-plus-quantifier": "error",
			"regexp/prefer-predefined-assertion": "error",
			"regexp/prefer-question-quantifier": "error",
			"regexp/prefer-range": "error",
			"regexp/prefer-set-operation": "error",
			"regexp/prefer-star-quantifier": "error",
			"regexp/prefer-unicode-codepoint-escapes": "error",
			"regexp/prefer-w": "error",
			"regexp/simplify-set-operations": "error",
			"regexp/sort-flags": "error",
			"regexp/strict": "error",
			"regexp/use-ignore-case": "error",
			"vitest/require-mock-type-parameters": "off",
			// Type-aware (tsgolint) rules: only active under `vp run lint:type-aware`.
			// Curated starter set; severity is "warn" while the codebase catches up.
			"@typescript-eslint/await-thenable": "warn",
			"@typescript-eslint/no-floating-promises": "warn",
			"@typescript-eslint/no-misused-promises": "warn",
			"@typescript-eslint/no-unnecessary-type-assertion": "warn",
			// The rest of the type-aware rule set that `--type-aware` would otherwise
			// enable via the correctness/suspicious category defaults above; left off
			// until we've reviewed them individually.
			"@typescript-eslint/consistent-return": "off",
			"@typescript-eslint/no-base-to-string": "off",
			"@typescript-eslint/no-duplicate-type-constituents": "off",
			"@typescript-eslint/no-misused-spread": "off",
			"@typescript-eslint/no-redundant-type-constituents": "off",
			"@typescript-eslint/no-unnecessary-type-conversion": "off",
			"@typescript-eslint/no-unnecessary-type-parameters": "off",
			"@typescript-eslint/no-unsafe-type-assertion": "off",
			"@typescript-eslint/restrict-template-expressions": "off",
			"@typescript-eslint/unbound-method": "off",
		},
		ignorePatterns: [
			...(cloudflare.ignorePatterns ?? []),
			/** The bot's repository (git submodule), linted by its own tooling */
			"vendor/**",
			// Kept identical to the bot's files (typed-json-pin.spec.ts):
			"server/database/typed-json/**",
			/** newt/ui components, copied from its registry: kept as written so `newtui diff` stays clean */
			"app/components/ui/**",
			".output/**",
			".data/**",
			".nuxt/**",
			".nitro/**",
			".cache/**",
			"dist/**",
			"node_modules/**",
			"coverage/**",
			"playwright-report/**",
			"test-results/**",
			"server/database/generated/**/*",
			".github/hooks/**/*",
			".gemini/**/*",
			".agent/**/*",
			".agents/**/*",
			".skilld/**/*",
			".skills/**/*",
			".claude/**/*",
		],
		overrides: [
			{
				files: ["**/*.vue"],
				rules: {
					"react/rules-of-hooks": "off",
					"react/immutability": "off",
					"react/globals": "off",
					"react/purity": "off",
				},
			},
			{
				files: ["scripts/**/*.ts"],
				rules: {
					"no-console": "off",
				},
			},
			{
				// h3 v2 and Nitro v3 still export the h3 v1 helpers, marked `@deprecated`.
				// Server code uses the web-standard API instead (docs/arch/server-api.md#h3-v2-conventions).
				files: ["server/**/*.ts", "test/unit/server/**/*.ts"],
				rules: {
					"no-restricted-imports": ["error", { patterns: H3_V1_HELPER_PATTERNS }],
				},
			},
			{
				files: ["**/*.?([cm])ts", "**/*.?([cm])tsx", "**/*.vue"],
				plugins: ["typescript"],
				rules: {
					"no-undef": "off",
					"no-redeclare": [
						"error",
						{
							builtinGlobals: false,
						},
					],
					"no-unused-vars": "off",
					"no-useless-constructor": "off",
					"no-unused-expressions": [
						"error",
						{
							allowShortCircuit: true,
							allowTaggedTemplates: true,
							allowTernary: true,
						},
					],
					"@typescript-eslint/ban-ts-comment": [
						"error",
						{
							"ts-expect-error": "allow-with-description",
						},
					],
					"@typescript-eslint/consistent-type-definitions": ["error", "interface"],
					"@typescript-eslint/consistent-type-imports": [
						"error",
						{
							disallowTypeAnnotations: false,
							fixStyle: "separate-type-imports",
							prefer: "type-imports",
						},
					],
					"@typescript-eslint/no-dynamic-delete": "off",
					"@typescript-eslint/no-explicit-any": "off",
					"@typescript-eslint/no-extraneous-class": "off",
					"@typescript-eslint/no-import-type-side-effects": "error",
					"@typescript-eslint/no-namespace": "error",
					"@typescript-eslint/no-non-null-assertion": "off",
					"@typescript-eslint/no-require-imports": "error",
					"@typescript-eslint/prefer-as-const": "error",
					"@typescript-eslint/triple-slash-reference": "off",
				},
			},
			{
				files: ["**/test/**/*.?([cm])[jt]s?(x)"],
				plugins: ["vitest", "typescript"],
				rules: {
					"vitest/consistent-test-it": [
						"error",
						{
							fn: "it",
							withinDescribe: "it",
						},
					],
					"vitest/no-identical-title": "error",
					"vitest/no-import-node-test": "error",
					"vitest/prefer-hooks-in-order": "error",
					"vitest/prefer-lowercase-title": "error",
					"vitest/require-mock-type-parameters": "off",
					"vitest/valid-title": "error",
					"no-unused-expressions": "off",
				},
			},
			{
				files: ["**/*.vue"],
				plugins: ["vue", "typescript"],
				rules: {
					"vue/no-arrow-functions-in-watch": "error",
					"vue/no-deprecated-destroyed-lifecycle": "error",
					"vue/no-export-in-script-setup": "error",
					"vue/no-lifecycle-after-await": "error",
					"vue/prefer-import-from-vue": "error",
					"vue/valid-define-emits": "error",
					"vue/valid-define-props": "error",
					"vue/no-multiple-slot-args": "warn",
					"vue/no-required-prop-with-default": "warn",
				},
			},
			{
				files: ["app/components/**/*.vue", "app/pages/**/@components/**/*.vue"],
				rules: {
					// Component filename casing: Allow PascalCase or kebab-case
					// Rationale: Preserves team convention of PascalCase for Vue components
					// - PascalCase (UserProfile.vue) is idiomatic in Vue ecosystem
					// - Visually distinguishes components from utilities
					// - Avoids mass renames that would break git history
					"unicorn/filename-case": [
						"warn",
						{
							cases: {
								kebabCase: true,
								pascalCase: true,
							},
						},
					],
				},
			},
			{
				files: [
					"**/types/**/*.ts",
					"**/types/**/*.d.ts",
					"**/utils/**/*.ts",
					"**/composables/**/*.ts",
					"**/mocks/**/*.ts",
					"server/database/settings/**/*.ts",
					"**/*.test.ts",
					"**/*.spec.ts",
				],
				rules: {
					// TypeScript files: Allow PascalCase, camelCase, or kebab-case
					// Rationale: Multiple naming conventions are idiomatic in different contexts:
					// - PascalCase for type-only files (ConfigurableData.d.ts)
					// - camelCase for class-based modules (AdderManager.ts, SettingsContext.ts)
					// - kebab-case for utility modules (auth-utils.ts, discord-api.ts)
					// Enforcing single style would require mass renames breaking git history
					"unicorn/filename-case": [
						"warn",
						{
							cases: {
								kebabCase: true,
								pascalCase: true,
								camelCase: true,
							},
						},
					],
				},
			},
			{
				files: [
					"**/*.config.?([cm])[jt]s?(x)",
					"**/*.config.*.?([cm])[jt]s?(x)",
					"**/scripts/**/*.?([cm])[jt]s?(x)",
					"app/components/OgImage/**",
				],
				plugins: ["typescript"],
				rules: {
					"no-await-in-loop": "off",
					"no-console": "off",
				},
			},
			...(baseline.lint?.overrides ?? []),
		],
	},
	fmt: {
		quoteProps: "consistent",
		semi: true,
		tabWidth: 4,
		trailingComma: "all",
		useTabs: true,
		experimentalTailwindcss: {
			stylesheet: "./app/assets/css/main.css",
			functions: ["tv", "cn"],
		},
		experimentalSortPackageJson: true,
		experimentalSortImports: {
			groups: [
				"type-import",
				["type-parent", "type-sibling", "type-index", "type-internal"],
				"value-builtin",
				"value-external",
				"value-internal",
				["value-parent", "value-sibling", "value-index"],
				"side_effect",
				"import",
				"unknown",
			],
			newlinesBetween: false,
			internalPattern: ["@/**", "~/**", "~~/**", "#server/**", "#shared/**"],
		},
		overrides: [
			{
				files: ["*.yml"],
				options: {
					tabWidth: 2,
					useTabs: false,
				},
			},
			{
				files: ["README.md"],
				options: {
					tabWidth: 2,
					useTabs: false,
					printWidth: 80,
					proseWrap: "always",
				},
			},
		],
		ignorePatterns: [
			"vendor/",
			"server/database/typed-json/",
			"app/components/ui/",
			"app/lib/utils.ts",
			".nuxt/",
			"dist/",
			"node_modules/",
			"*.config.js",
			".node-version",
			".env",
			".env.*",
			"pnpm-lock.yaml",
			"yarn.lock",
			"package-lock.json",
			"*.log",
			"*.min.js",
			"*.min.css",
			"*.png",
			"*.jpg",
			"*.jpeg",
			"*.gif",
			"*.svg",
			".github/hooks/**/*",
			"coverage/",
			".agents/",
			".agent/",
			".skilld",
			".skills/",
			".claude/",
		],
	},
	staged: {
		"i18n/locales/**/*.json":
			"node ./lunaria/lunaria.ts && vp run i18n:schema && git add i18n/schema.json i18n/schemas",
		"*.{js,ts,mjs,cjs,vue}": (files) => {
			const filtered = files.filter((f) => !isAgentToolingPath(f));
			return filtered.length ? `vp lint --fix ${filtered.join(" ")}` : [];
		},
		"*.{js,ts,mjs,cjs,vue,json,yml,md,html,css}": (files) => {
			const filtered = files.filter((f) => !isAgentToolingPath(f));
			return filtered.length ? `vp fmt ${filtered.join(" ")}` : [];
		},
	},
	test: {
		// Logs from tests that pass are expected noise; a failing test still prints its own.
		silent: "passed-only",
		projects: [
			{
				resolve: {
					alias: {
						"~": `${rootDir}/app`,
						"~~": `${rootDir}`,
						"#server": `${rootDir}/server`,
						"#shared": `${rootDir}/shared`,
					},
				},
				test: {
					environment: "node",
					include: ["test/unit/**/*.{test,spec}.ts"],
					name: "unit",
				},
			},
			() =>
				defineVitestProject({
					test: {
						environment: "nuxt",
						environmentOptions: {
							nuxt: {
								domEnvironment: "happy-dom",
								overrides: {
									runtimeConfig: {
										public: {
											clientId: "test-discord-client-id",
										},
									},
									vue: { runtimeCompiler: true },
									experimental: {
										payloadExtraction: false,
									},
									pwa: { pwaAssets: { disabled: true } },
									// Use nuxt-msw's Node server helper only in the Nuxt test project.
									msw: { enable: true, testUtils: true },
									sentry: { enabled: false },
									sitemap: { enabled: false },
									ogImage: { enabled: false },
								},
								rootDir,
							},
						},
						include: ["test/nuxt/**/*.{test,spec}.ts"],
						exclude: ["test/nuxt/**/*.browser.spec.ts"],
						setupFiles: ["test/nuxt/setup.ts"],
						hookTimeout: NUXT_HOOK_TIMEOUT,
						name: "nuxt",
					},
				}),
			// Specs that measure layout or computed styles: happy-dom draws nothing.
			() =>
				defineVitestProject({
					test: {
						browser: {
							enabled: true,
							instances: [{ browser: "chromium", headless: true }],
							// Nuxt's environment imports the app before a spec runs, and an import map
							// rule cannot replace a module that is already imported: keep mocks on request
							// interception, as `mockNuxtImport` needs.
							importMapMocks: false,
							provider: playwright(),
						},
						environment: "nuxt",
						environmentOptions: {
							nuxt: {
								overrides: {
									runtimeConfig: {
										public: {
											clientId: "test-discord-client-id",
										},
									},
									vue: { runtimeCompiler: true },
									experimental: {
										payloadExtraction: false,
									},
									pwa: { pwaAssets: { disabled: true } },
									sentry: { enabled: false },
									sitemap: { enabled: false },
									ogImage: { enabled: false },
								},
								rootDir,
							},
						},
						include: ["test/nuxt/**/*.browser.spec.ts"],
						setupFiles: ["test/nuxt/setup-browser.ts"],
						hookTimeout: NUXT_HOOK_TIMEOUT,
						name: "nuxt-browser",
					},
				}),
		],
		coverage: {
			enabled: true,
			include: ["{app,server,shared}/**/*.{ts,vue}"],
			// Satori OG templates are not Vue SFCs Vitest's V8 remapper can parse.
			exclude: ["app/components/OgImage/**"],
			provider: "v8",
		},
	},
});

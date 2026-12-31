/**
 * Forbidden-Pattern Guardrail
 *
 * AGENTS.md and docs/arch record invariants that a reviewer cannot be expected to remember:
 * each one was a production failure or a silent misconfiguration before it
 * became a rule. This file turns the greppable ones into failing tests, and each
 * rule carries its reason so the failure message explains itself.
 *
 * Every rule also ships a `bad` and a `good` snippet. They keep the detectors
 * honest: a regex that stops matching its own counter-example fails here instead
 * of silently passing the repository.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../../..");

const SKIPPED_DIRECTORIES = new Set([
	"node_modules",
	".nuxt",
	".output",
	".git",
	".data",
	".claude",
	".agents",
	".skills",
]);

interface Rule {
	id: string;
	/** Why the pattern is forbidden. Shown on failure. */
	reason: string;
	/** Files or directories, relative to the repository root. */
	roots: string[];
	extensions: string[];
	/** Returns one entry per violation found in `source`. */
	violations: (source: string) => string[];
	/** Must produce at least one violation. */
	bad: string;
	/** Must produce none. */
	good: string;
}

/**
 * Block and line comments, so prose cannot trip a rule. String literals are
 * copied verbatim: a glob such as `".output/**\/public/**\/*.map"` must not be
 * read as the start of a block comment.
 */
function stripComments(source: string): string {
	let output = "";
	for (let i = 0; i < source.length; i++) {
		const char = source[i] ?? "";
		const next = source[i + 1];
		if (char === '"' || char === "'" || char === "`") {
			const end = skipString(source, i);
			output += source.slice(i, end + 1);
			i = end;
		} else if (char === "/" && next === "/") {
			while (i < source.length && source[i] !== "\n") i++;
			output += "\n";
		} else if (char === "/" && next === "*") {
			const end = source.indexOf("*/", i + 2);
			i = end === -1 ? source.length : end + 1;
		} else {
			output += char;
		}
	}
	return output;
}

function matches(source: string, pattern: RegExp, label: string): string[] {
	const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
	return Array.from(source.matchAll(new RegExp(pattern.source, flags)), () => label);
}

/**
 * One entry per `callee({ ... })` whose object has `property` written as a
 * string literal directly on it. A `property` of a nested object, such as the
 * `code` of an error's `data`, is another contract and does not count.
 */
function stringPropertiesOf(source: string, callee: string, property: string, label: string) {
	const found: string[] = [];
	const start = new RegExp(String.raw`${callee.replaceAll(".", String.raw`\.`)}\(\s*\{`, "g");
	const key = new RegExp(String.raw`${property}\s*:\s*["'\x60]`, "y");
	for (const call of source.matchAll(start)) {
		const open = call.index + call[0].length - 1;
		const close = matchingBrace(source, open);
		let depth = 0;
		for (let i = open; i < (close === -1 ? source.length : close); i++) {
			const char = source[i];
			if (char === '"' || char === "'" || char === "`") i = skipString(source, i);
			else if (char === "{" || char === "[" || char === "(") depth++;
			else if (char === "}" || char === "]" || char === ")") depth--;
			else if (depth === 1 && /[{,\s]/.test(source[i - 1] ?? "")) {
				key.lastIndex = i;
				if (key.test(source)) found.push(label);
			}
		}
	}
	return found;
}

/** Text between the first `<template>` and the last `</template>` of an SFC. */
function templateOf(source: string): string {
	const start = source.indexOf("<template");
	const end = source.lastIndexOf("</template>");
	return start === -1 || end === -1 ? "" : source.slice(start, end);
}

/** Index of the closing quote of the string literal that opens at `index`. */
function skipString(source: string, index: number): number {
	const quote = source[index];
	for (let i = index + 1; i < source.length; i++) {
		if (source[i] === "\\") i++;
		else if (source[i] === quote) return i;
	}
	return source.length;
}

/** Index of the `}` that closes the `{` at `open`, or -1. Braces inside strings are ignored. */
function matchingBrace(source: string, open: number): number {
	let depth = 0;
	for (let i = open; i < source.length; i++) {
		const char = source[i];
		if (char === '"' || char === "'" || char === "`") i = skipString(source, i);
		else if (char === "{") depth++;
		else if (char === "}" && --depth === 0) return i;
	}
	return -1;
}

/**
 * Body of `name: { ... }` declared directly on the object passed to
 * `defineNuxtConfig()`. Blocks of the same name nested deeper, such as
 * `content.experimental` or `ui.experimental`, belong to other options.
 */
function nuxtConfigBlock(source: string, name: string): string | undefined {
	const call = source.indexOf("defineNuxtConfig(");
	const open = call === -1 ? -1 : source.indexOf("{", call);
	const close = open === -1 ? -1 : matchingBrace(source, open);
	if (close === -1) return undefined;

	const key = new RegExp(`${name}\\s*:\\s*\\{`, "y");
	let depth = 0;
	for (let i = open; i < close; i++) {
		const char = source[i];
		if (char === '"' || char === "'" || char === "`") {
			i = skipString(source, i);
		} else if (char === "{") {
			depth++;
		} else if (char === "}") {
			depth--;
		} else if (depth === 1 && !/[\w$.]/.test(source[i - 1] ?? "")) {
			key.lastIndex = i;
			const match = key.exec(source);
			if (match) {
				return source.slice(i, matchingBrace(source, i + match[0].length - 1) + 1);
			}
		}
	}
	return undefined;
}

function collectFiles(root: string, extensions: string[]): string[] {
	const absolute = join(ROOT, root);
	if (!existsSync(absolute)) return [];
	if (statSync(absolute).isFile()) return [absolute];

	const files: string[] = [];
	const walk = (directory: string): void => {
		for (const entry of readdirSync(directory, { withFileTypes: true })) {
			if (SKIPPED_DIRECTORIES.has(entry.name)) continue;
			const path = join(directory, entry.name);
			if (entry.isDirectory()) walk(path);
			else if (extensions.some((extension) => entry.name.endsWith(extension)))
				files.push(path);
		}
	};
	walk(absolute);
	return files;
}

/** Roots that match no file, so a rule cannot lose coverage of one root unnoticed. */
function unmatchedRoots(roots: string[], extensions: string[]): string[] {
	return roots.filter((root) => collectFiles(root, extensions).length === 0);
}

const V5_DEFAULT_FLAGS = [
	"typedPages",
	"routeTypedFetch",
	"payloadExtraction",
	"inlineErrorRendering",
	"navigateToEarlyReturn",
	"extractSerializablePageMeta",
	"normalizePageNames",
	"watcher",
];

const RELATIVE_IMPORT = /\bfrom\s+["'](\.{1,2}\/[^"']*)["']/g;

const RULES: Rule[] = [
	{
		id: "no-legacy-conf-in-dashboard-access",
		reason: 'The settings command was renamed from conf. Running the permission nodes on "conf" makes the site\'s matcher ignore every node but *, so canManage() must run them on "settings" (RenamedCommands keeps old nodes on conf working).',
		roots: ["server/utils/discord"],
		extensions: [".ts"],
		violations: (source) =>
			matches(
				stripComments(source),
				/\.run\(\s*[\w.]+\s*,\s*["']conf["']/,
				'nodes.run(member, "conf")',
			),
		bad: 'await nodes.run(member, "conf");',
		good: 'await nodes.run(member, "settings");',
	},
	{
		id: "no-forced-session-fetch-in-oauth-callback",
		reason: "fetchSession({ force: true }) bypasses the jwe cookie cache the callback just wrote and races the eventually-consistent KV write, so a successful sign-in shows a false 'session not found'. Use fetchSessionWithRetry() and a plain fetchSession().",
		roots: ["app/pages/oauth/callback.vue", "app/utils/oauth-session-retry.ts"],
		extensions: [".vue", ".ts"],
		violations: (source) =>
			matches(
				stripComments(source),
				/fetchSession\(\s*\{[^}]*\bforce\s*:\s*true/,
				"fetchSession({ force: true })",
			),
		bad: "await fetchSession({ force: true });",
		good: "await fetchSession();",
	},
	{
		id: "no-discord-redirect-env-var",
		reason: "The Discord redirect URI is derived from NUXT_PUBLIC_SITE_URL by resolveDiscordRedirectURI(). A separate variable drifts, and when it is empty better-auth silently substitutes a callback Discord has not registered.",
		roots: [
			"app",
			"server",
			"shared",
			"modules",
			"config",
			"scripts",
			"nuxt.config.ts",
			".env.example",
		],
		extensions: [".ts", ".vue", ".mjs", ".js", ".json", ".example", ".toml"],
		violations: (source) =>
			matches(
				stripComments(source),
				/NUXT_OAUTH_DISCORD_REDIRECT_URL/,
				"NUXT_OAUTH_DISCORD_REDIRECT_URL",
			),
		bad: "const url = process.env.NUXT_OAUTH_DISCORD_REDIRECT_URL;",
		good: "const url = runtimeConfig.public.siteUrl;",
	},
	{
		id: "runtime-config-through-use-runtime-config",
		reason: "runtimeConfig is declared in nuxt.config.ts and each key is overridden at run time by the NUXT_* variable named after its path. Reading process.env, or a module that captures the config once, misses those overrides on the Worker.",
		roots: ["app", "server", "shared"],
		extensions: [".ts", ".vue"],
		violations: (source) => {
			const code = stripComments(source);
			return [
				...matches(code, /process\.env\.NUXT_\w+/, "process.env.NUXT_*"),
				...matches(
					code,
					/from\s+["'][^"']*(?:utils\/runtimeConfig|config\/runtime)(?:\.ts)?["']/,
					"runtime config module",
				),
			];
		},
		bad: "const url = process.env.NUXT_PUBLIC_SITE_URL;",
		good: "const url = useRuntimeConfig().public.siteUrl;",
	},
	{
		id: "no-nuxt-auth-utils",
		reason: "nuxt-auth-utils was removed in the better-auth migration (#297). Import session state from useUserSession() and types from #nuxt-better-auth, never from #auth-utils.",
		roots: ["app", "server", "shared", "modules", "config"],
		extensions: [".ts", ".vue"],
		violations: (source) =>
			matches(
				stripComments(source),
				/\bfrom\s+["'](?:nuxt-auth-utils|#auth-utils)["']/,
				"import from nuxt-auth-utils / #auth-utils",
			),
		bad: 'import type { User } from "#auth-utils";',
		good: 'import type { AuthUser } from "#nuxt-better-auth";',
	},
	{
		id: "no-local-get-user-session",
		reason: "The module auto-imports a server util named getUserSession into every server/ file, and a local declaration silently shadows it module-wide. The local helper is called resolveHandlerSession.",
		roots: ["server"],
		extensions: [".ts"],
		violations: (source) =>
			matches(
				stripComments(source),
				/\b(?:function|const|let|var)\s+getUserSession\b/,
				"local getUserSession declaration",
			),
		bad: "function getUserSession(event) {}",
		good: "function resolveHandlerSession(event) {}",
	},
	{
		id: "no-value-import-from-nuxt-better-auth",
		reason: "#nuxt-better-auth is an ambient declare module, not a real alias, so it can only be imported for types. A value import fails at runtime.",
		roots: ["app", "server", "shared", "test"],
		extensions: [".ts", ".vue"],
		violations: (source) =>
			matches(
				stripComments(source),
				/^[ \t]*import\s(?!\s*type\b)[^;]*?\bfrom\s*["']#nuxt-better-auth["']/m,
				"value import from #nuxt-better-auth",
			),
		bad: 'import { useAuth } from "#nuxt-better-auth";',
		good: 'import type { AuthUser } from "#nuxt-better-auth";',
	},
	{
		id: "no-secret-or-base-url-in-server-auth-config",
		reason: "@nuxtjs/better-auth spreads its own secret and baseURL over defineServerAuth(), so both are silently ignored. baseURL comes from runtimeConfig.public.siteUrl.",
		roots: ["server/auth.config.ts"],
		extensions: [".ts"],
		violations: (source) =>
			matches(
				stripComments(source),
				/^\s*(?:secret|baseURL)\s*:/m,
				"secret or baseURL key in server auth config",
			),
		bad: "export default defineServerAuth({\n\tbaseURL: 'https://wolfstar.rocks',\n});",
		good: "export default defineServerAuth({\n\ttrustedOrigins: () => [],\n});",
	},
	{
		id: "translate-with-ts-not-t",
		reason: "Nuxt I18n Micro's t() can return an object or array for a non-leaf key. ts() is the string-safe variant with the same signature, so components destructure ts from useI18n().",
		roots: ["app"],
		extensions: [".vue", ".ts"],
		violations: (source) =>
			matches(
				stripComments(source),
				/const\s*\{[^}]*\bt\b[^}]*\}\s*=\s*useI18n\(/,
				"t destructured from useI18n()",
			),
		bad: "const { t } = useI18n();",
		good: "const { ts } = useI18n();",
	},
	{
		id: "no-vue-i18n-literal-escapes-in-locales",
		reason: "Nuxt I18n Micro does not understand vue-i18n's literal escapes: {'@'} would render verbatim in the feedback placeholder. Write @ and | directly. Tolgee still holds some values from before the Micro migration, so scripts/tolgee-pull-remap.ts replaces them on a pull and this rule catches anything that gets in another way.",
		roots: ["i18n/locales"],
		extensions: [".json"],
		violations: (source) => matches(source, /\{'[^'"]*'\}/, "a vue-i18n literal escape"),
		bad: '"email_placeholder": "your{\'@\'}email.com"',
		good: '"email_placeholder": "your@email.com"',
	},
	{
		id: "no-get-locale-in-template",
		reason: "Nuxt I18n Micro exposes locale state as plain getters, so $getLocale() in a template never re-renders on a locale switch. Read it through useAppLocale().",
		roots: ["app"],
		extensions: [".vue"],
		violations: (source) =>
			matches(templateOf(source), /\$getLocale\s*\(/, "$getLocale() in a template"),
		bad: "<template><span>{{ $getLocale() }}</span></template>",
		good: "<template><span>{{ locale }}</span></template>",
	},
	{
		id: "no-v5-defaults-in-experimental",
		reason: "future.compatibilityVersion: 5 already enables these flags. Repeating them in experimental hides the flags the project really overrides.",
		roots: ["nuxt.config.ts"],
		extensions: [".ts"],
		violations: (source) => {
			const config = stripComments(source);
			// A moved or renamed config would otherwise pass vacuously.
			if (!config.includes("defineNuxtConfig(")) {
				return ["defineNuxtConfig() not found, so experimental cannot be checked"];
			}
			const body = nuxtConfigBlock(config, "experimental") ?? "";
			return V5_DEFAULT_FLAGS.filter((flag) => new RegExp(`\\b${flag}\\s*:`).test(body));
		},
		bad: "export default defineNuxtConfig({\n\texperimental: {\n\t\ttypedPages: true,\n\t},\n});",
		good: "export default defineNuxtConfig({\n\tcontent: {\n\t\texperimental: { typedPages: true },\n\t},\n\texperimental: {\n\t\tearly404: true,\n\t},\n});",
	},
	{
		id: "explicit-extensions-in-natively-loaded-files",
		reason: "Nuxt 5 loads nuxt.config.ts and local modules natively in Node before falling back to jiti, so relative imports need an explicit .ts (or .json with { type: 'json' }) extension.",
		roots: ["nuxt.config.ts", "modules", "config", "test/e2e"],
		extensions: [".ts"],
		violations: (source) =>
			Array.from(stripComments(source).matchAll(RELATIVE_IMPORT), (match) => match[1] ?? "")
				.filter((specifier) => !/\.(?:ts|mts|json|mjs|js)$/.test(specifier))
				.map((specifier) => `extensionless import ${specifier}`),
		bad: 'import { pwa } from "./config/pwa";',
		good: 'import { pwa } from "./config/pwa.ts";',
	},
	{
		id: "one-database-client-for-the-server",
		reason: "server/database/prisma.ts builds the server's only Prisma client. On the Cloudflare build a Worker refuses I/O across requests, so `db` resolves there to the request's own client; a client built anywhere else would carry one request's connection into the next. Import `db` from #server/database/prisma.",
		roots: [
			"server/api",
			"server/auth.config.ts",
			"server/cloudflare",
			"server/database/index.ts",
			"server/database/settings",
			"server/plugins",
			"server/routes",
			"server/utils",
			"shared",
		],
		extensions: [".ts"],
		violations: (source) =>
			matches(
				stripComments(source),
				/from\s+["']@prisma\/orm-postgres\/(?:runtime|serverless)["']/,
				"a Prisma client factory import",
			),
		bad: 'import postgres from "@prisma/orm-postgres/runtime";',
		good: 'import { db } from "#server/database/prisma";',
	},
	{
		id: "social-routes-check-the-member",
		reason: "Staryl's secret acts for every server and Staryl checks no member, so the authorize hook of a Social route is the only gate between a signed-in member and another server's subscriptions. Pass `authorize: authorizeSocialManager`. See docs/arch/external-modules.md.",
		roots: ["server/api/guilds/[guild]/social"],
		extensions: [".ts"],
		violations: (source) =>
			/\bauthorize:\s*authorizeSocialManager\b/.test(stripComments(source))
				? []
				: ["a route without the authorizeSocialManager hook"],
		bad: "export default defineWrappedResponseHandler(async () => readState(), { auth: true });",
		good: "export default defineWrappedResponseHandler(async () => readState(), {\n\tauth: true,\n\tauthorize: authorizeSocialManager,\n});",
	},
	{
		id: "staryl-secret-stays-on-the-server",
		reason: "starylApiSecret acts for every server in Staryl. It is a server-only key of the runtime config: read in app/ or shared/, it would be an empty string at best and a leaked secret if it ever moved under `public`. Call the dashboard's own /api/guilds/:guild/social routes instead.",
		roots: ["app", "shared"],
		extensions: [".ts", ".vue"],
		violations: (source) =>
			matches(stripComments(source), /\bstarylApi(?:Secret|Url)\b/, "Staryl's API settings"),
		bad: "const { starylApiSecret } = useRuntimeConfig();",
		good: 'const state = await $fetch("/api/guilds/1/social");',
	},
	{
		id: "ring-token-stays-on-the-server",
		reason: "ringApiToken is the token Ring maps to WolfStar. It is a server-only key of the runtime config: read in app/ or shared/, it would be an empty string at best and a leaked secret if it ever moved under `public`. Ask the dashboard's own /api/guilds/:guild/experiments route instead.",
		roots: ["app", "shared"],
		extensions: [".ts", ".vue"],
		violations: (source) =>
			matches(stripComments(source), /\bringApi(?:Token|Url)\b/, "Ring's API settings"),
		bad: "const { ringApiToken } = useRuntimeConfig();",
		good: 'const state = await $fetch("/api/guilds/1/experiments");',
	},
	{
		id: "cache-max-age-in-seconds",
		reason: "Nitro's cache reads `maxAge` and `staleMaxAge` in seconds, but `seconds()`, `minutes()`, `hours()` and `days()` of shared/utils/times.ts answer milliseconds: `maxAge: hours(1)` kept Discord members and guilds for 41 days. Write `seconds.fromHours(1)` or a number of seconds.",
		roots: ["server"],
		extensions: [".ts"],
		violations: (source) =>
			matches(
				stripComments(source),
				/\b(?:maxAge|staleMaxAge)\s*:\s*(?:seconds|minutes|hours|days|months|years)\(/,
				"a cache age in milliseconds",
			),
		bad: "defineCachedFunction(fn, { maxAge: hours(1) });",
		good: "defineCachedFunction(fn, { maxAge: seconds.fromHours(1) });",
	},
	{
		id: "error-codes-from-catalogs",
		reason: "An error's `code` is the contract the dashboard branches on. A string literal in `createError({ code })` drifts from the client's `switch` without a type error; the typed catalogs of shared/errors/ own the code, the status and the copy, and the client compares on `factory.code`. Add the error to its context's catalog and throw it.",
		roots: ["server"],
		extensions: [".ts"],
		violations: (source) =>
			stringPropertiesOf(
				stripComments(source),
				"createError",
				"code",
				"createError with a code written as a string",
			),
		bad: 'throw createError({ message: "No", status: 404, code: "unknown-command" });',
		good: "throw commandRuleErrors.UNKNOWN_COMMAND();",
	},
	{
		id: "audit-actions-from-registry",
		reason: "An audit action is stored in the hash-chained AuditEvent table and read back by the activity feed. A string literal in `log.audit({ action })` skips the typed actions of shared/audit/actions.ts, so a rename is no type error and the feed silently stops listing it. Add the action there and audit with its creator.",
		roots: ["server"],
		extensions: [".ts"],
		violations: (source) =>
			stringPropertiesOf(
				stripComments(source),
				".audit",
				"action",
				"an audit action written as a string",
			),
		bad: 'log.audit({ action: "guild.settings.update", actor });',
		good: "log.audit(guildAudit.SETTINGS_UPDATE({ actor }));",
	},
	{
		id: "no-discordjs-rest-in-client-code",
		reason: "A value import of @discordjs/rest from app/ or shared/ puts the REST client and all of discord-api-types in the client's entry chunk, on every page. Import its types only, or call it from server/.",
		roots: ["app", "shared"],
		extensions: [".ts", ".vue"],
		violations: (source) =>
			matches(
				source,
				/\b(?:import|export)\b(?!\s+type\b)[^;"'()]*["']@discordjs\/rest["']/,
				"@discordjs/rest",
			),
		bad: `import { CDN } from "@discordjs/rest";`,
		good: `import type { ImageURLOptions } from "@discordjs/rest";\nimport { x } from "y";`,
	},
];

describe("forbidden patterns", () => {
	describe.each(RULES)("$id", (rule) => {
		it("detects its own counter-example", () => {
			expect(rule.violations(rule.bad).length).toBeGreaterThan(0);
		});

		it("allows its own good example", () => {
			expect(rule.violations(rule.good)).toEqual([]);
		});

		it("holds across the repository", () => {
			// A moved or renamed root would otherwise drop its checks silently, even
			// while another root of the same rule still matches files.
			expect(
				unmatchedRoots(rule.roots, rule.extensions),
				`${rule.id}: no files matched these roots`,
			).toEqual([]);

			const files = rule.roots.flatMap((root) => collectFiles(root, rule.extensions));

			const found = files.flatMap((file) =>
				rule
					.violations(readFileSync(file, "utf-8"))
					.map(
						(violation) => `${relative(ROOT, file).split(sep).join("/")}: ${violation}`,
					),
			);

			expect(found, `${rule.id}: ${rule.reason}`).toEqual([]);
		});
	});

	describe("detector scope", () => {
		const experimentalRule = RULES.find((rule) => rule.id === "no-v5-defaults-in-experimental");

		it("checks the top-level experimental block when a nested one comes first", () => {
			const source = `export default defineNuxtConfig({
				content: { experimental: { sqliteConnector: "native" } },
				experimental: { typedPages: true },
			});`;

			expect(experimentalRule?.violations(source)).toEqual(["typedPages"]);
		});

		it("ignores a flag name that only appears in a nested block", () => {
			const source = `export default defineNuxtConfig({
				ui: { experimental: { typedPages: true } },
				experimental: { early404: true },
			});`;

			expect(experimentalRule?.violations(source)).toEqual([]);
		});

		it("reports a config it cannot find instead of passing", () => {
			expect(experimentalRule?.violations("export default {};").length).toBeGreaterThan(0);
		});

		it("keeps code after a glob string and drops the comment", () => {
			const source = `const maps = ".output/**/public/**/*.map"; // typedPages: true
const flag = "kept"; /* block */ const next = 1;`;

			expect(stripComments(source)).toBe(
				`const maps = ".output/**/public/**/*.map"; \nconst flag = "kept";  const next = 1;`,
			);
		});

		it("reads the real nuxt.config.ts through to its top-level experimental block", () => {
			const config = stripComments(readFileSync(join(ROOT, "nuxt.config.ts"), "utf-8"));

			expect(nuxtConfigBlock(config, "experimental")).toContain("early404");
		});

		describe("the @discordjs/rest rule", () => {
			const restRule = RULES.find((rule) => rule.id === "no-discordjs-rest-in-client-code");

			it.each([
				`import "@discordjs/rest";`,
				`import rest from "@discordjs/rest";`,
				`import * as rest from "@discordjs/rest";`,
				`import {\n\tCDN,\n} from "@discordjs/rest";`,
				`export { CDN } from "@discordjs/rest";`,
			])("refuses %j", (source) => {
				expect(restRule?.violations(source)).toHaveLength(1);
			});

			it.each([
				`import type { ImageURLOptions } from "@discordjs/rest";`,
				`export type { ImageURLOptions } from "@discordjs/rest";`,
				`import { x } from "y";\nimport type { ImageURLOptions } from "@discordjs/rest";`,
			])("allows %j", (source) => {
				expect(restRule?.violations(source)).toEqual([]);
			});
		});

		it("names a root that matches no file", () => {
			expect(
				unmatchedRoots(
					["app/pages/oauth/callback.vue", "app/pages/oauth/moved-callback.vue"],
					[".vue"],
				),
			).toEqual(["app/pages/oauth/moved-callback.vue"]);
		});
	});

	describe("removed OAuth state endpoints", () => {
		it.each(["server/api/auth/discord.get.ts", "server/utils/oauth-state.ts"])(
			"does not bring back %s",
			(path) => {
				// better-auth's own /api/auth/sign-in/social and /api/auth/callback/discord
				// routes own the OAuth flow and its CSRF state.
				expect(existsSync(join(ROOT, path))).toBe(false);
			},
		);
	});
});

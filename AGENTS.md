# Core Requirements

- The end goal is stability, speed, great user experience, and accessibility.
- WolfStar.rocks is a Nuxt 4 full-stack dashboard for **WolfStar** (Discord moderation bot) and **Staryl** (social notifications bot). Built with Vue 3, TypeScript, Prisma ORM 8, and PostgreSQL, featuring Discord OAuth2 authentication and guild management.
- Always reference these instructions first and fall back to search or documentation queries only when you encounter unexpected information.

## Read First

- [`VISION.md`](VISION.md) — the product filter: mission, money posture, seven principles, anti-scope. Read before any product, scope, or design decision. When it conflicts with the code, VISION wins.
- [`GLOSSARY.md`](GLOSSARY.md) — every product term and the words it replaces. Read before a user-visible string, a route segment, or a doc heading.
- [`COPY.md`](COPY.md) — canonical strings, claims policy, and banned language. Read before writing or changing any user-visible text.
- [`.claude/DESIGN.md`](.claude/DESIGN.md) — the visual system: tokens, components, motion. Read before UI work.
- [`docs/arch/`](docs/arch/README.md) — architecture notes for each area: auth, i18n, storage, audit, transitions, tokens. The Traps list below says which one to open.

## Code Quality Requirements

- Follow standard TypeScript conventions and best practices with strict mode
- Use the Composition API with `<script setup lang="ts">` when creating Vue components
- Lean on Nuxt auto-imports instead of manual Vue/Nuxt imports
- Use clear, descriptive variable and function names
- Accessibility should always be a first-class consideration and should be part of the initial planning and design
- Add comments only to explain complex logic or non-obvious implementations
- Write unit tests for core functionality using `vitest`
- Write end-to-end tests using Playwright and `@nuxt/test-utils`
- Consolidate component accessibility (axe) assertions into `test/nuxt/a11y.spec.ts` instead of scattering `runAxe()` checks across individual component spec files; keep hydration/behavior tests in the component's own spec file
- Keep functions focused and manageable (generally under 50 lines)
- Use error handling patterns consistently
- Ensure you write strictly type-safe code, for example by ensuring you always check when accessing an array value by index
- Type-aware Oxlint rules (tsgolint-backed, e.g. `@typescript-eslint/no-floating-promises`) run only via the opt-in `pnpm vp run lint:type-aware` task — they are not part of `pnpm lint:fix` or the CI `lint` gate yet
- Never cast things to `any`

## Naming Conventions

| Type             | Convention       | Example                 |
| ---------------- | ---------------- | ----------------------- |
| Directories      | kebab-case       | `guild-settings/`       |
| TypeScript files | kebab-case       | `auth-utils.ts`         |
| Vue Components   | PascalCase       | `GuildSettings.vue`     |
| API Routes       | kebab-case       | `guild-settings.get.ts` |
| Variables        | camelCase        | `guildId`, `isLoading`  |
| Constants        | UPPER_SNAKE_CASE | `API_BASE_URL`          |
| Types/Interfaces | PascalCase       | `GuildSettings`         |

## Architecture Notes

The long-form notes for each area live in [`docs/arch/`](docs/arch/README.md). Read the matching file before changing that area. The traps below are the rules that fail silently when forgotten.

| Area                                                  | Read                                                                   |
| ----------------------------------------------------- | ---------------------------------------------------------------------- |
| `nuxt.config.ts`, Nuxt 5 flags, import extensions     | [`docs/arch/nuxt-5.md`](docs/arch/nuxt-5.md)                           |
| `server/api/**` handlers, rate limiting, skew guard   | [`docs/arch/server-api.md`](docs/arch/server-api.md)                   |
| Vue components, Discord embed, link cards, error page | [`docs/arch/vue-components.md`](docs/arch/vue-components.md)           |
| Sign-in, sessions, tokens, feedback                   | [`docs/arch/auth.md`](docs/arch/auth.md)                               |
| Appearance, language, and motion preferences          | [`docs/arch/settings.md`](docs/arch/settings.md)                       |
| Locale files, Tolgee, Nuxt I18n Micro                 | [`docs/arch/i18n.md`](docs/arch/i18n.md)                               |
| Workers KV storage, rate-limit storage                | [`docs/arch/storage-and-caching.md`](docs/arch/storage-and-caching.md) |
| Cloudflare Workers build, beta.wolfstar.rocks         | [`docs/arch/cloudflare-workers.md`](docs/arch/cloudflare-workers.md)   |
| Audit events and the hash chain                       | [`docs/arch/audit-logging.md`](docs/arch/audit-logging.md)             |
| Router View Transitions                               | [`docs/arch/view-transitions.md`](docs/arch/view-transitions.md)       |
| Color tokens, theme selectors                         | [`docs/arch/design-tokens.md`](docs/arch/design-tokens.md)             |
| Blog posts, changelog entries and their images        | [`docs/blog.md`](docs/blog.md)                                         |
| Social, and any module held by another service        | [`docs/arch/external-modules.md`](docs/arch/external-modules.md)       |

## Traps

Each line is a rule that has failed in production or fails silently. The linked note carries the reason.

- **Nuxt 5.** Never repeat `typedPages`, `payloadExtraction`, `routeTypedFetch` and the other Nuxt 5 defaults in `experimental`. Keep `nitroLegacy: false`. Import server helpers from `nuxt/server`, or `nitro/h3` and `nitro/*` for Nitro-specific APIs. Server code reads the request from `event.req`, never `event.node`, and never calls the global `$fetch`. Relative imports in `nuxt.config.ts`, `modules/`, `config/` and `test/e2e/` carry an explicit `.ts` extension. New entry points are real pages or `definePageMeta` aliases, not middleware redirects. ([nuxt-5](docs/arch/nuxt-5.md))
- **Handlers.** Wrap every `server/api` handler with `defineWrappedResponseHandler` or `defineWrappedCachedResponseHandler`. Per-request permission checks such as `canManage()` go in the `authorize` option, never in the handler body, so they run on cache hits. Validate queries with shared Valibot schemas. ([server-api](docs/arch/server-api.md))
- **Skew protection.** Do not remove `app/plugins/skew-protection.client.ts` while `skewProtection.updateStrategy` is `"polling"`. Without it every `/api/**` call from a prerendered entry page returns 409. ([server-api](docs/arch/server-api.md))
- **Auth config.** Never set `secret` or `baseURL` in `defineServerAuth()`. The Discord redirect URI comes from `runtimeConfig.public.siteUrl` via `resolveDiscordRedirectURI()`, and `NUXT_OAUTH_DISCORD_REDIRECT_URL` must not return. `prompt: "consent"` stays set. Do not reintroduce a custom OAuth state endpoint. ([auth](docs/arch/auth.md))
- **Sessions.** The OAuth callback loads the session with `fetchSessionWithRetry()` and a plain `fetchSession()`, never `fetchSession({ force: true })`. `#nuxt-better-auth` is importable for types only. The local server helper is `resolveHandlerSession`, not `getUserSession`. The session user id is not the Discord snowflake. ([auth](docs/arch/auth.md))
- **Translations.** Untranslated keys are empty strings, never English copies. Components call `ts()`, never `t()`. Read the locale through `useAppLocale()`. In-page anchors pass `:locale="false"`. Locale sources use plain interpolation. Never prune the `nuxtSiteConfig` keys in `common.json`. ([i18n](docs/arch/i18n.md))
- **Storage.** On a Worker the cache and the rate limiters are on KV bindings through the fallback driver, which uses memory while a binding is not there. ([storage-and-caching](docs/arch/storage-and-caching.md))
- **Workers.** On the Cloudflare build no database client, connection or timer outlives the request that made it: import `db` from `server/database/prisma.ts`, which resolves to the request's client, and never build a client at module scope. An audit write happens inside the drain hook, not in a later batch. ([cloudflare-workers](docs/arch/cloudflare-workers.md))
- **Bot notify.** A write of guild settings, auto-moderation rules or automatic channels runs `notifyGuildSettingsUpdate()` inside its transaction, or the running bot keeps its cached copy until it restarts. `Transaction.submit()`, `writeAutoModerationRules()` and `writeAutoChannels()` already do; a new write path must too. ([server-api](docs/arch/server-api.md))
- **Audit trail.** A dashboard write path emits its audit event, and a denied attempt emits its own. `authAudit.LOGIN`, `LOGOUT`, `SESSION_REFRESH` and `OAUTH_STATE_INVALID` are defined but not emitted today. Treat that as a known gap. Audit `changes` stay JSON-serializable. Actions come from `shared/audit/actions.ts` (`guildAudit.SETTINGS_UPDATE({ … })`), never a string written at the call site, and keep their stored names (`guild.settings.update`), since the bot reads and writes the same table; they are not an evlog audit catalog for that reason. ([audit-logging](docs/arch/audit-logging.md))
- **Error codes.** An error with a `code` is thrown from a typed catalog of `shared/errors/` (`throw honeypotErrors.SAME_CHANNEL()`), never `createError({ code: "…" })`, and the client and the tests compare on `factory.code`. One catalog is one context, one prefix, one file. ([server-api](docs/arch/server-api.md#error-catalogs))
- **View Transitions.** OAuth pages and any page that redirects on mount set `definePageMeta({ viewTransition: false })`. Do not add a `view-transition-name` to a shared element without a per-page uniqueness audit. ([view-transitions](docs/arch/view-transitions.md))
- **Color.** No hardcoded color literals in components, pages, or layouts. Theme-conditional CSS uses the `theme-light` and `theme-dark` variants, never a bare `[data-theme]` selector. Only one DaisyUI theme declares `default: true`. ([design-tokens](docs/arch/design-tokens.md))
- **External modules.** Social is Staryl's: the dashboard reads and writes it through Staryl's API, never Staryl's database, and only from a server route. Staryl's secret acts for every server, so each of those routes takes an `authorize` hook built with `authorizeGuildManager()`. Its switch and its subscriptions are not keys of `GuildData`: never stage them, and never count them with `MODULE_SWITCH_KEYS`. ([external-modules](docs/arch/external-modules.md))
- **Runtime config.** `runtimeConfig` is declared in `nuxt.config.ts`, and a key is set by the `NUXT_*` variable named after its path, at run time. Read it with `useRuntimeConfig()` inside the function that uses it; never at module scope, never from `process.env` in app or server code, and never through a module that re-exports it. A key the server cannot run without gets a schema from `config/runtime-config.ts`, so a missing value stops the server (`NUXT_E8014`) instead of failing one request later. ([nuxt-5](docs/arch/nuxt-5.md))
- **Components.** No reactive state at module scope. Assign guild settings changes with `setGuildDataChange()`, never an `as any` cast. ([vue-components](docs/arch/vue-components.md))

A forbidden-pattern test enforces the greppable subset of these traps in `test/unit/guardrails/forbidden-patterns.test.ts`. Add a rule there when a new trap can be matched by text.

## Development Commands

```bash
pnpm dev                         # Development server (http://localhost:3000)
pnpm dev:pwa                     # Development server with local PWA behavior enabled
pnpm build                       # Production build
pnpm blog:cover <slug>           # Draw a blog post's cover from its frontmatter (docs/blog.md)
pnpm build:test                  # Test-mode production build through vite-plus
pnpm generate                    # Static generation
pnpm preview                     # Preview production build locally
pnpm lint:fix                    # Run linter and auto-fix issues (oxlint + oxfmt)
pnpm typecheck                   # TypeScript type checking
pnpm vp run knip                 # Report unused files, exports, and dependencies
pnpm vp run i18n:check           # Audit locale feature files against en/*
pnpm i18n:check:fix              # Sync locale keys (empty placeholders for missing)
pnpm vp run i18n:report          # Fail on missing/unused/dynamic i18n keys in app/**
pnpm i18n:report:fix             # Remove unused keys from all locale feature files
pnpm vp run i18n:schema          # Regenerate i18n/schemas/*.schema.json from en/*
pnpm vp run build:lunaria        # Build Lunaria status.json
pnpm tolgee:push                 # Push extracted strings to Tolgee (project 33768)
pnpm tolgee:pull                 # Pull translations from Tolgee and remap into i18n/locales/
pnpm tolgee:ensure-languages     # Create any Tolgee project languages missing from .tolgeerc.cjs
pnpm test                        # Run all Vitest projects
pnpm test:unit                   # Run unit tests
pnpm test:nuxt                   # Nuxt component/API tests
pnpm test:browser                # Playwright E2E tests against a prebuilt app
pnpm test:browser:prebuilt       # Playwright E2E tests against an existing prebuilt app
pnpm test:a11y                   # Lighthouse accessibility checks in dark and light modes
pnpm test:a11y:prebuilt          # Lighthouse accessibility checks against an existing prebuilt app
pnpm test:perf                   # Lighthouse performance checks
pnpm test:perf:prebuilt          # Lighthouse performance checks against an existing prebuilt app
pnpm start:playwright:webserver  # Preview a test build on port 5678 for Playwright
pnpm audit:verify                # Replay and verify the AuditEvent hash chain
pnpm design:lint                 # Lint .claude/DESIGN.md with designmd
pnpm skills:install              # Install/refresh skill packages via skilld (--direct --agent codex)
pnpm skills:list                 # List skill packages skilld currently tracks
pnpm skills:sync                 # Sync skilld skill packages (plain output)
pnpm skills:check                # Check skilld skills are in sync without writing
pnpm storybook                   # Start Storybook dev server (http://localhost:6006)
pnpm build-storybook             # Build static Storybook output
pnpm vp run zizmor               # Lint GitHub Actions workflows for security issues (zizmor)
pnpm vp run zizmor:fix           # Auto-fix zizmor findings
pnpm vp run lint:type-aware      # Opt-in Oxlint type-aware linting (tsgolint); not part of the default lint/CI gate
pnpm prisma:generate             # Emit the Prisma ORM 8 contract artefacts (alias of prisma8:emit)
pnpm prisma8:emit                # prisma contract emit → server/database/generated/prisma/
git submodule update --remote vendor/wolfstar  # Move to the bot's latest contract (then prisma:generate + typecheck)
```

Rarely-used tasks are no longer wrapped in `package.json`; run the underlying
binary through `pnpm exec` instead:

```bash
pnpm exec prisma skills sync                # Refresh the vendored Prisma 8 reference docs (.agents/skills/prisma-8)
pnpm exec knip --fix                        # Auto-fix unused files, exports, and dependencies
pnpm exec taze                              # Interactive dependency updates
pnpm exec tolgee extract print              # Print strings the Tolgee CLI would extract (dry run)
pnpm exec pwa-assets-generator              # Regenerate PWA icon assets
pnpm test:browser:prebuilt --ui             # Playwright UI mode against a prebuilt app
pnpm test:browser:prebuilt --update-snapshots  # Update Playwright snapshots
```

## Prisma and Database Conventions

- The database layer is **Prisma ORM 8 only** (`@prisma/orm-postgres`), set up the way the bot's `projects/database` package is (wolfstar-project/wolfstar, V7). Prisma 7 — `schema.prisma`, `@prisma/client`, the pg adapter, `prisma migrate` — is gone and must not come back; before touching anything here, read the vendored `prisma-8` skill (`pnpm exec prisma skills sync` refreshes it for the installed version)
- The data contract is **not in this repository**. `vendor/wolfstar` is a git submodule of the bot's repository (wolfstar-project/wolfstar, tracking its `main` branch, where `V7` was merged), and `prisma.config.ts` reads `vendor/wolfstar/projects/database/src/contract.prisma` from it. The bot changes the contract and migrates the database first; this app then moves to that state by bumping the submodule (`git submodule update --remote vendor/wolfstar`, or the Renovate PR — `git-submodules` is enabled in `renovate.json`). Never copy the contract into this repo and never edit anything under `vendor/`
- A submodule bump is a database change: after it, run `pnpm prisma:generate` and fix what `pnpm typecheck` reports. `server/database/settings/columns.ts`, `storage.ts` and `constants.ts` are ports of the bot's files of the same name and have to follow them by hand, since the bot's sources import its own build output and cannot be imported from here. So is `shared/utils/dashboard-access.ts` of the bot's `settings/access.ts`, and `test/unit/shared/utils/dashboard-access-pin.spec.ts` runs the two against each other. `test/unit/server/database/contract-pin.spec.ts` fails if the emitted contract's storage hash is not the one the pinned bot commit records in `projects/database/migrations/app/refs/db.json`
- Only the contract (and that `refs/db.json`) is read from the submodule. It is excluded from lint, format, knip and Tailwind's source scan; keep it that way
- `pnpm prisma:generate` emits `contract.json` / `contract.d.ts` into `server/database/generated/prisma/` (gitignored). Both it and `postinstall` first run `scripts/ensure-contract.ts`, which initializes the submodule when it is not checked out, so a plain `git clone` and CI checkouts without `submodules: true` still work
- The bot owns and migrates the shared database. `prisma.config.ts` wires no `migrations` directory on purpose: never run `prisma db sign`, `prisma db update`, `prisma migration plan` or `prisma contract infer` from this repo; the bot's migrations are in `vendor/wolfstar/projects/database/migrations/`. `server/database/migrations/` is the frozen SQL record of how the tables the contract marks `@@control(external)` were created before the bot's ORM 8 migrations took over — keep it append-only and do not expect any script here to apply it
- `server/database/prisma.ts` exports `db`, the one client: `postgres<Contract>({ url, contractJson, extensions: [typedRuntimeDescriptor], middleware: [lints()] })`. The typed-JSON extension (`prisma-orm-extension-typed-json`, pinned and patched in `pnpm-workspace.yaml` exactly as the bot pins it) gives the contract's `typed.Json("PrismaJson.X")` columns their types; those names are declared in the global `PrismaJson` namespace in `shared/types/prisma.ts`. `lints()` refuses an `UPDATE`/`DELETE` without a `WHERE`
- Snowflakes are `BIGINT` columns and `timestamp(3)` columns are `TimestampString`. Convert at the boundary: ids cross the API as strings (a `bigint` makes `JSON.stringify` throw), and timestamps go through `asTimestampString()` / `timestampStringToUtcIso()` in `server/utils/timestamp-string.ts`, which read the zoneless text as UTC
- A guild's settings are spread over normalized tables (`Guild`, `Modules`, `GuildLogs`, `GuildRoles`, …) but the app — like the bot — works with one flat `GuildData` object. `server/database/settings/columns.ts` maps every flat key to its table, column and conversion kind, and `GuildData`'s type is derived from that map and the contract; `storage.ts` (`fetchGuildData()`, `writeGuildData()`) reads the tables and writes the changed ones in one transaction, creating the parent rows a change needs. `columns.ts`, `storage.ts` and `constants.ts` mirror the bot's files of the same name: to add a setting, add its column and default in both repos
- `parseSettingsChanges()` (`server/database/settings/validation.ts`) is the only gate between a PATCH body and those tables: it refuses unknown keys and values of the wrong type, and `null` resets a key to its default. A column added to `Columns` without a validator is refused rather than written unchecked
- Auto-moderation is one `GuildAutoModerationRule` row per rule (type, thresholds, actions, JSON options), not per-filter columns. The rule types, limits, defaults and normalizers live in `shared/utils/automod-rules.ts`, ported from the bot's `settings/automod/types.ts`
- The V7 model has no command prefix, no reaction roles and no `selfmod*` / `events*` settings. The `messagesModeration*` keys are the moderation table's direct message and display switches (`moderation.direct-message` and `moderation.display-*` in a settings file); the bot turned the direct message on by default after the pinned contract, so `getDefaultGuildSettings()` follows the bot. Audit rows written before the move keep their V6 keys, so `shared/utils/audit-field-metadata.ts` aliases the renamed ones (`LEGACY_AUDIT_FIELD_ALIASES`) to keep the activity feed readable
- `AuditEvent` is hash-chained and tamper-evident; `CommandLog` is not hash-chained and is written directly by the bot/shared PostgreSQL producer

## Dashboard (`/app`)

- The guild dashboard is a single client-rendered page, `app/pages/app.vue` (route rule `"/app": { ssr: false }`), rendered inside `app/layouts/dashboard.vue`. The guild snowflake never appears in the URL: `useActiveGuild()` (`app/composables/useActiveGuild.ts`) holds `activeGuildId`, the open `section` (a slug such as `""` for Home, `modules`, `automod`, `moderation`, `roles`, `honeypot`, `appeals`, `channels`, `commands`, `logs`) and the `logsTab`, and `app/plugins/active-guild.client.ts` mirrors them to the `wolfstar-active-guild` localStorage key so a reload lands on the same server and section
- `useGuildData()`, `useGuildSettings()` and `useGuildSettingsChanges()` are keyed by the active guild (one `useState` map per store), so switching servers never leaks another guild's settings or staged edits
- Switch sections or guilds through `useDashboardNavigation()` (`goToSection()`, `goToGuild()`), never by writing the state directly from components: with staged changes the switch is parked in `pendingNavigation` and the layout's "Unsaved Changes" dialog confirms or cancels it. In-dashboard links to other sections are buttons calling `goToSection()`, not `NuxtLink`s
- `/guilds/:id/manage/*` and `/guilds/:id/logs/*` are legacy routes: the pages under `app/pages/(app)/guilds/[...id]/` only record the guild and section into state on the client and `navigateTo("/app")`. Do not add new pages under `/guilds/`
- The Modules section (`app/components/guild/settings/Modules.vue`) and the Home summary card read the module registry in `shared/utils/guild-modules.ts`: one entry per flag of the `Modules` table (`modulesAutomod`, `modulesModeration`, `modulesRoles`) with its label, help key, icon and the section that configures it. Next to them they show the two modules with a table of their own: the Appeals, whose switch `appealsEnabled` is in `OWN_TABLE_MODULE_SWITCHES` and so is counted and flipped with the flags (`MODULE_SWITCH_KEYS`), the Honeypot, whose switch `modulesHoneypot` is in `OWN_TABLE_MODULE_SWITCHES` too and which catches only while `honeypotChannel` is also set, and the three lists of channels (Auto-Delete, Auto-Purge, Auto-Message), on while they have a row and counted from `useAutoChannels`. The Events are a module with a switch, `modulesLogs` (the `logs` column of `Modules`): turned off, the bot sends no log of the server's events (the `logs*` channels), while the moderation log, the reports and the honeypot's log, which belong to other modules, are still sent. A module whose switch does not do all it says yet can carry a `noteKey` in the registry, a line its card shows under the description; none needs one today. Commands and Logs are not modules: they are sections of their own in the unlabelled group of the sidebar. The `Modules` table still has a `commands` column, but the bot dropped it from its settings, so `GuildData` has no key for it. A module's section opens on `GuildModuleBanner` (`app/components/guild/ModuleBanner.vue`): Auto Moderation and Moderation put their switch in it, and the Auto-Delete, Auto-Purge and Auto-Message pages, which have no switch in the bot, show whether a channel keeps them on
- The honeypot's channel, action and warning are shown, not edited (`BotManagedHoneypotSettings`): only `/honeypot` in Discord posts, rewrites or takes down the warning in the channel and checks the bot's permissions there, so a dashboard write would leave a channel with no warning, or a warning naming the wrong action. The PATCH route still takes them, as the bot's own import does
- A settings section whose controls each edit one `GuildData` key as-is (a channel or role picker, a multi-picker, a switch, a whole number, a choice between a few words) is built from `useSettingsForm({ one, many, toggles, numbers, choices })` (`app/composables/useSettingsForm.ts`) and the entry lists in `shared/utils/settingsDataEntries.ts`: the composable returns the state, the Valibot schema, `mapToGuildData` and the error handler, and the entry types (`SingleSettingKey`, `ListSettingKey`, `ToggleSettingKey`, `NumberSettingKey`, `ChoiceSettingKey`) only accept keys of the right value type. The ranges of the numbers and the words of the choices live in `shared/utils/settings-choices.ts`, which the server validator reads too. Switch rows are `GuildSettingsToggleRow`, numbers `GuildSettingsNumberField` and choices `GuildSettingsChoiceCards`. Do not hand-write a schema or a `mapToGuildData` for such a section
- A section may hold more than one `GuildSettingsForm` (Commands does). Each form only removes its own reverted keys from the staged draft; it must never clear the whole draft
- Auto-moderation rules are rows, not `GuildData` keys, so they bypass the staged-changes bar: `useAutomodRules()` (`app/composables/useAutomodRules.ts`) calls `GET/POST /api/guilds/:guild/automod/rules` and `PATCH/DELETE …/rules/:rule`, each call writes at once and returns `{ ok, value | code }`, and the list is patched with the server's answer. The UI is `app/components/guild/automod/` (`Rules.vue`, `RuleEditor.vue`, `DurationInput.vue`); the editor's form shape and its conversion to a request body live in `app/utils/automod-rule-draft.ts`. Server side, `server/utils/automod/` holds the body validator (`validation.ts`, ported from the bot, including its `confusables` word normalization), the write queue and name rules (`rules.ts`), and the route helpers (`route.ts`): the routes take `authorizeAutoModerationManager` as their `authorize` option, read its result with `useManagedGuild(event)`, and audit every change under `automodRule.<name>`
- Auto-Delete, Auto-Purge and Auto-Message are rows too, one per channel (`GuildAutoDelete`, `GuildAutoPurge`, `GuildAutoMessage`, the bot's `/autodelete`, `/autopurge` and `/automessage`), and like the rules they bypass the staged-changes bar: `useAutoChannels(slug)` reads `GET /api/guilds/:guild/<slug>` and writes with `PUT` and `DELETE …/<slug>/:channel`, each at once. The limits and body parsers are ported from the bot in `shared/utils/auto-channels.ts` (delays and intervals in whole seconds, as the columns keep them); `server/utils/auto-channels/write.ts` writes under a queue and an advisory lock per guild and table, keeps a schedule's next run while its interval stays (it leaves the column alone, since the bot moves it after each run under no lock of ours), and `assertGuildTextChannel` refuses a channel that is no text or announcement channel of the guild, since the channel is unique in each table whatever the guild. The routes take `authorizeAutoChannelManager` (`server/utils/guilds/manager.ts` builds it and the rules' one) and audit every change under `<kind>.<channel>`. The UI is `app/components/guild/auto/` (`Section.vue` holds the header, the states, the shared `Editor.vue` and the stop dialog) with a page per table in `app/components/guild/settings/Auto*.vue`. The bot reads Auto-Purge and Auto-Message from the database every minute, and caches Auto-Delete, but drops that cache on the `guild_settings_update` notification of every write, so a change here applies at once and the page says nothing about a restart
- The bot caches settings and rules per process and only drops that cache on its own writes. A change made here reaches the database at once, but the bot acts on it only once its cache is invalidated — this is a bot-side concern, the same for settings and rules
- Who opens a server's dashboard besides the owner and the admins is decided by dashboard access rules (`shared/utils/dashboard-access.ts`), entries of `permissions.users` / `permissions.roles` marked by a `dashboard` key (`"allow"` or `"deny"`) and kept with two empty `allow`/`deny` lists, so code that reads every entry of those columns as a permission node finds no command in them. `manage()` (`server/utils/discord/index.ts`) checks the owner, then the member's own rule, then the rule of their highest role, `@everyone` included (`accessSubject` adds it, since `member.roles` never lists it), and only without a rule falls back to the admin check and the legacy nodes, which it runs on `settings` (never `conf`, the command's old name). Only the owner or a member who passes the admin check alone may write the rules, and a write that would lock its writer out is refused (`assertCanEditDashboardAccess`, `server/utils/dashboard-access.ts`). The section is `access` (`app/components/guild/settings/Access.vue`): it imports a legacy node that names the dashboard (`settings`, `conf`, `*`, `Management.*`, `Management.settings`) on a click, lists the others as not convertible with a JSON download, and lets the owner remove every legacy node (`DELETE /api/guilds/:guild/access/legacy`, confirmed with `REMOVE`). The bot applies the same rules wherever the settings are managed (`canManageServerSettings`)
- The Commands section is one page: the disabled commands, a row for the rule of every command (`*`), and tiles that open one rule editor per command (`app/components/guild/commands/RuleEditor.vue`, `shared/utils/command-rules.ts` ports the bot's reader). The editor saves the WolfStar rule (`PUT /api/guilds/:guild/command-rules/:command`, which takes `*` and the member lists; category targets such as `Moderation.*` stay `/commands`-only) and, when "Also in Discord" is on, writes the same rule as Discord's own command permissions (`commandRuleOverwrites()` in `shared/utils/command-permissions.ts`; `*` is the app default, keyed by the application id). Nothing stores that switch: it is on when the command has Discord permissions of its own, and `commandDiscordState()` tells rules that match from rules changed in Discord. Discord's side is written with the user's own token, which needs `applications.commands.permissions.update`: every sign-in asks for that scope (`DISCORD_OAUTH_SCOPES`), a session from before it was added is asked to sign in again, and the server reads which scopes a token has from `GET /oauth2/@me` (`server/utils/discord/token-scopes.ts`), since the account cookie never updates its stored scope. `PUT /api/guilds/:guild/command-permissions/:command` re-reads the command's set from Discord and refuses with 409 when it differs from the snapshot the page read, checks the editor first (`checkEditorRequirements`), and writes the whole set. The 100-row limit, `@everyone` = the guild id and All channels = the guild id minus one are in `shared/utils/command-permissions.ts`
- Social is the one module WolfStar does not hold: Staryl does, behind its guild API. `useSocialModule()` (`app/composables/useSocialModule.ts`) reads `GET /api/guilds/:guild/social` and writes with `PATCH` (the switch), `POST …/subscriptions`, `DELETE …/subscriptions/:channel/:source`, `POST …/twitch` and `DELETE …/twitch/:channel/:subscription` (Twitch live), each at once, and answers `{ ok, value | code }`; its `status` is `loading`, `unavailable` (Staryl cannot be reached, or the site has no `NUXT_STARYL_API_URL` and `NUXT_STARYL_API_SECRET`), `not-installed` (Staryl is not in the server) or `ready`. The routes call Staryl through `callExternalService()` (`server/utils/external-service.ts`), which returns a failure as a value and parses the answer with the schemas of `shared/utils/social.ts`; `server/utils/social/route.ts` maps a failure to a status and a code, and audits a change under `social.enabled`, `social.<channel>.<source>` or `social.twitch.<channel>.<subscription>`. The section is `app/components/guild/settings/Social.vue`; the Modules page shows the module in a group of its own (`EXTERNAL_GUILD_MODULES`, `GuildExternalModuleCard`), outside the count and outside Enable all and Disable all. The add dialog lists Twitch live and every source Staryl answers as manageable, and disables one Staryl has no credentials for. It lists the subscriptions of connected accounts (Instagram, TikTok) and does not change them
- The Anti-Nuke is the bot's guard against a member or an app that bans, deletes or changes things in bulk (wolfstar-project/wolfstar#460). Its seven settings are `GuildData` keys (`antiNuke*`, the `GuildAntiNuke` table, the switch `antiNukeEnabled` counted in `OWN_TABLE_MODULE_SWITCHES`) and are staged with the save bar. The policy of each category (`GuildAntiNukePolicy`, one row per server and category; a category with no row uses the default of the bot, `DEFAULT_ANTI_NUKE_POLICIES`, and Restore default deletes the row) bypasses the staged-changes bar: `useAntiNukePolicies()` reads `GET /api/guilds/:guild/antinuke/policies` and writes with `PUT` and `DELETE …/policies/:category`, each at once. The incidents (`AntiNukeIncident`) are the bot's and only read, newest first, with `useAntiNukeIncidents()` (`GET …/antinuke/incidents?before=&limit=`): show `actionCount`, never `entries.length`, which stops at 50, and show an entry's `targetName` as text, since the executor chose it. Returning the roles and dismissing an incident stay in Discord. **Only the owner and the immune users write any of it, and only the owner writes the immune lists**: the check runs under a per-guild advisory lock on the immune users the table holds then, see [server-api](docs/arch/server-api.md#who-may-write-the-anti-nuke). A new write path of the Anti-Nuke must take that lock and run `getAntiNukeWriteDenial()`. The section is `app/components/guild/settings/AntiNuke.vue` with `app/components/guild/antinuke/`; copy is in `guild_settings.antinuke.*`
- Onboarding is the sequence of stages a new member must pass, each with a challenge (the bot's `GuildOnboarding`, `GuildOnboardingStage` and `OnboardingVerification`, wolfstar-project/wolfstar#418). Only its switch, `onboardingEnabled`, is a `GuildData` key, staged with the save bar and counted with the module switches (`OWN_TABLE_MODULE_SWITCHES`). The stages and the log channel bypass the staged-changes bar: `useOnboarding()` (`app/composables/useOnboarding.ts`) reads `GET /api/guilds/:guild/onboarding` and writes with `PATCH` (the log channel), `POST …/onboarding/stages`, `PATCH` and `DELETE …/stages/:stage` and `PUT …/stages/order`, each at once, and every route answers the whole `OnboardingState`. Every write sends the `revision` it read: the store takes it in the write's transaction (`UPDATE … SET revision = revision + 1 WHERE revision = $read`, `server/database/settings/onboarding/store.ts`), and a write that read an older one answers 409 `{ code: "conflict" }`, which turns on the section's conflict notice until the administrator reloads. The bot's panel in Discord takes the same revision, so neither side overwrites the other. The limits, the reader of a stage (`parseOnboardingStage()`) and the readiness check (`onboardingReadiness()`, which answers the tagged blockers the section lists with their fix) are in `shared/utils/onboarding.ts`, for the bot to port; `server/utils/onboarding/stages.ts` holds the rules of a change over the `OnboardingStore` interface, so they are tested with a store in memory, and `server/utils/onboarding/discord.ts` asks Discord, fresh, for what the readiness reads (Community, Discord's own onboarding, the bot's permissions and highest role). The routes take `authorizeOnboardingManager`, refuse a role the bot cannot give (422 `role`) and a log channel it cannot post in (422 `logPermissions` with the missing permissions, the saved channel staying as it was), and audit a change under `onboardingStage.<name>`, `onboarding.order` or `onboarding.logChannel`. The verification message is posted from the dashboard too: `PUT …/onboarding/message` (`{ channelId, revision }`, `useOnboarding().postMessage()`) checks the channel like the log channel (422 `messageChannel` or `messagePermissions` with the missing permissions, nothing posted), then `postOnboardingMessage()` (`server/utils/onboarding/message.ts`) follows the bot's panel: it posts the new message through Discord's REST API, remembers it in the revision-guarded transaction (`writes.setMessage()`, which also tells the bot), and only then deletes the old one; a refused write (409) deletes the new message again, and a message that stands in the channel already is edited in place and writes nothing. The message and its button's custom ID (`onboardingVerify.<guild>.start`) are a port of the bot's `renderOnboardingMessage()`, and the copy is English: the server side has no translator, and the bot's panel puts it back in the server's language when it edits it. The change is audited under `onboarding.message`, as `<channel>/<message>`, so a message posted again in the same channel is recorded too; a failed deletion of the old message after the write is ignored, as the write stands. A `Captcha` stage is passed on `/verify/:guild` (`app/components/verify/OnboardingCaptcha.vue`), which shows it once the Join Guard checkpoint does not hold the member: `GET /api/verify/:guild` answers the stage the member waits at as `onboarding` (`findOnboardingCaptchaWait()`), and `POST /api/verify/:guild/onboarding` checks that the member still waits at the stage the page showed, then the Turnstile token, then inserts an `OnboardingRequest` with `NOTIFY onboarding_request` in one transaction (`server/utils/onboarding/verify.ts`); the bot passes the member and writes why it could not, which the page polls at `GET …/onboarding/requests/:request`. A refused captcha is no attempt. The editor offers `Captcha` only while both Turnstile keys are set (`isOnboardingCaptchaAvailable()`, the state's `captchaAvailable`); without them a stage that has it is blocked. The UI is `app/components/guild/onboarding/` with the section in `app/components/guild/settings/Onboarding.vue`; in copy, Discord's own feature is always "Discord's onboarding"
- A setting can sit behind an experiment of Ring, which decides which servers it is offered to (`GATED_SETTING_EXPERIMENTS` in `shared/utils/experiments.ts`: the setting key and the experiment key, `{YYYYMMDD}-wolfstar-{category}-{name}` as Ring made it, which the bot keeps in its own `ExperimentKeys`). The server reads Ring's snapshot (`@wolfstar/experiments`, `NUXT_RING_API_URL` and `NUXT_RING_API_TOKEN`, the token being Ring's `INTERNAL_API_WOLFSTAR_TOKEN`) from a route or a handler only: `server/utils/experiments.ts` keeps it for a minute in the isolate and starts no timer. `eligibleSettings()` is none without Ring, before its first answer or for an experiment it does not know. `GET /api/guilds/:guild/experiments` lists them for a manager, `useGuildExperiments()` reads it and `Channels.vue` offers the Experimental Logs Layout toggle only to those, `settings.patch` refuses to turn a gated setting on for a server that is not in it (403, audited as a denied settings access; turning it off or resetting is always allowed) and the settings import leaves a gated setting that the file turns on out for such a server. The bot checks the experiment too and uses the layout only where the setting and the experiment are both on, so a server that is later taken out of the experiment keeps the saved value and gets the old layout. A new gated setting is one entry in that map, its toggle filtered like the one in `Channels.vue`, and its experiment created in Ring
- `resolveLegacyDashboardSection()` (`app/utils/guild-dashboard.ts`) maps pre-V7 slugs from old `/guilds/:id/manage/*` links (`moderation/word`, `events`, …) to the section that holds those settings now

## Guild Logs and Activity Patterns

- The moderation cases are the first tab of the Logs section, Cases (`app/components/guild/cases/`: `Panel`, `Table`, `Dialog`, `Detail`, `History`; `Panel` is rendered by `app/components/guild/logs/Panel.vue`), and the sidebar has no entry of its own for them. The list is `GET /api/guilds/:guild/logs/moderation` (its `q` also finds a member's or a moderator's ID and a case number); one case, with the note only the moderators read, the proof, why it was closed and the history of its edits, is `GET /api/guilds/:guild/cases/:case` (`readCaseDetail()`, `server/utils/moderation/case-detail.ts`, read through `useModerationCase()`). The row mapping both share is in `server/utils/moderation/cases.ts`. The old `/guilds/:id/logs/moderation` and `/warnings` links open Cases. Reading needs the dashboard (`canManage`), and the note of the moderators only comes to the moderator level (`isCaseModerator()`, `server/utils/moderation/access.ts`, which also sets `canEdit` on the detail). Editing, archiving and deleting a case are the bot's to do and need that level: `PATCH /api/guilds/:guild/cases/:case`, `POST …/:case/archive` and `DELETE …/:case` check it in `authorize` (`authorizeCaseModerator()`, `server/utils/moderation/case-write.ts`, a denial is audited), validate the body with `parseCaseEditData()` / `parseCaseCloseData()` (`shared/utils/case-edit.ts`, ported from the bot's parsers) and send it through `botApiFetch()` as the member, so the bot's own check, the moderation log, the task of a timed case and the history of the case follow. A refusal is `{ code }` in `data` (`invalid` with its `errors`, `forbidden`, `notFound`, `unavailable`), a closed union like the automatic channels', and a change is audited under `case.<id>` with the text of the note left out. `useModerationCaseActions()` makes the three calls; the list route keeps its answer for half a minute, so after a write `useModerationLog().patchEntries()` shows the change at once instead of reading the list again
- Guild log routes live under `server/api/guilds/[guild]/logs/`; the client renders them in the Logs section of `/app` through `app/components/guild/logs/Panel.vue`
- Use `defineWrappedCachedResponseHandler` with `auth: true`, explicit `maxAge`, `swr: false`, `onError`, and route-specific rate limits for log endpoints
- Validate log route filters with `DashboardActivityQuerySchema`, `CommandLogQuerySchema`, or `ModerationLogQuerySchema` from `shared/schemas/log-queries.ts`
- Use `resolveGuildMembers()` and `fallbackMember()` from `server/utils/audit/resolve-members.ts` when log rows need Discord member metadata
- Guild permission checks (`canManage()`) belong in the `authorize` option, not the handler body, so they still run when the response is served from cache
- Client-side log data access lives in focused composables (`useAuditLog`, `useCommandLog`, `useModerationLog`) that accept `MaybeRefOrGetter` inputs and expose computed `entries` and `total`

## Storybook

- For component docs and story changes, use the installed `component-docs` and `write-stories` skills. Use `ui-review` for changes that affect rendered UI.
- Start `pnpm storybook` from the repository root before using the local Storybook MCP. Use the Chromatic MCP for published visual comparisons.
- Keep the existing Vitest and Chromatic checks. The `test-stories` skill requires Storybook's Vitest addon for test execution through MCP; this project does not enable that addon.

## Pre-commit Checklist

Before committing changes, always run:

1. `pnpm build` - Must build successfully
2. `pnpm lint:fix` - Fix any errors, warnings are acceptable
3. `pnpm typecheck` - Must pass without errors
4. `pnpm test` - All tests must pass

Commit messages must follow Conventional Commits: `<type>(<scope>): <subject>`

## Troubleshooting

- **Build issues:** Clear `.nuxt`, `.output`, and `node_modules/.cache`, then rebuild
- **`#server/database/generated/prisma/contract` not found, or contract types stale:** Run `pnpm prisma:generate` (it also initializes the `vendor/wolfstar` submodule when it is empty); run it again after every submodule bump
- **OAuth redirect fails:** Ensure the Discord Developer Portal lists `<NUXT_PUBLIC_SITE_URL>/oauth/callback` and `<NUXT_PUBLIC_SITE_URL>/oauth/guild` verbatim, and that `NUXT_PUBLIC_SITE_URL` is set on the deployed environment — the redirect URI is derived from it
- **Hot reload broken:** Check file watcher limits on Linux, restart dev server
- **Type errors after updates:** Run `pnpm nuxt prepare && pnpm prisma:generate`
- **Duplicate/incompatible `vue`, `discord-api-types`, or `@unhead/vue`/`unhead` types after a dependency update:** Check the `overrides` in `pnpm-workspace.yaml` still pin a single version of each — two copies make structurally identical (nominally-branded) types incompatible during typecheck
- **SSR crash reading a `discord-api-types` enum member (e.g. `Cannot read properties of undefined (reading 'VerifiedBot')`):** Vite SSR prebundling can produce a broken CJS interop stub of `discord-api-types/v10` where named enum exports are `undefined`. `vite.ssr.external: ["discord-api-types"]` in `nuxt.config.ts` keeps it external for Node/SSR; the client optimizer still prebundles `discord-api-types/v10` via `vite.optimizeDeps.include` (excluding it there breaks browser-mode Vitest). Module-scope code that reads enum members (e.g. marketing fixtures in `app/utils/constants.ts`) should inline the numeric values instead of importing the enum, so it's safe under either bundling path
- **`pnpm typecheck` reports unfamiliar diagnostics or behaves differently from stock `tsc`:** `pnpm-workspace.yaml` overrides `typescript` to `typescript-native-bridge` (the `tsgo` native-compiler bridge) — this is an intentional adoption for faster typechecking, not a stray pin, but diagnostic wording/coverage can differ subtly from stock `tsc`

**When in doubt:** Copy existing patterns from similar files (e.g., `server/api/guilds/**`, `app/components/discord/**`) before inventing new ones.

## Sentry and Source Maps

- Client source maps are hidden via `sourcemap.client: "hidden"` and uploaded to Sentry through `@sentry/nuxt`.
- Keep `sentry.sourcemaps.filesToDeleteAfterUpload` in `nuxt.config.ts` whenever changing source-map or build-output behavior so uploaded `.map` files are removed from `.output/**/public` and hidden deploy output directories.
- Sentry runtime configuration lives in `sentry.client.config.ts`, `sentry.server.config.ts`, and `server/cloudflare/sentry.ts`; keep DSNs and sampling in runtime config (`public.sentry`), not hardcoded values, and read the sample rate through `parseTracesSampleRate()`.
- `sentry.server.config.ts`'s `Sentry.init` `beforeSend` drops events for expected `createError()` HTTP statuses (400/401/403/404/409/429). It distinguishes deliberate application errors from h3-normalized upstream failures (e.g. an ofetch `FetchError` from the bot API) via h3's `unhandled` flag on the `__h3_error__`-marked exception — only `unhandled: false` (deliberate) errors are filtered, so unexpected upstream failures still reach Sentry.

<!-- nuxt-skill-hub:start -->

Use the `nuxt` skill as the Nuxt router/entrypoint for tasks in this repository.

<!-- nuxt-skill-hub:end -->

<!-- skilld -->

Before modifying code, check .agents/skills/ for relevant skills.
Read the SKILL.md for any matching package before proceeding.

<!-- /skilld -->

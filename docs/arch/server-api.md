# Server API patterns

Read before adding or changing a route under `server/api/`.

- Routes go under `server/api/` with HTTP suffix (`.get.ts`, `.post.ts`)
- Always wrap handlers with `defineWrappedResponseHandler` for auth + rate limiting
- Use `defineWrappedCachedResponseHandler` for cached responses
- The cache under Nitro v3 (ocache) rebuilds the request the resolver reads, keeping only the query names in `allowQuery` and only the headers it keys on, so cookies never reach it. `defineWrappedCachedResponseHandler` passes `allowQuery: true` unless a route sets its own, since the routes key on the whole query with `getKey`. A route that narrows `allowQuery` must key on the same names. A resolver must not read cookies; read the session in the outer handler (`auth`, `authorize`)
- Rate limiting (`server/utils/wrappedEventHandler.ts`) reserves a fixed- or sliding-window quota in storage before the handler runs and rolls the reservation back if the handler throws; it fails open (lets the request through) if the rate-limit storage read/write itself errors
- Use the `authorize` option (not an inline check in the handler body) for per-request permission checks — e.g. `canManage()` — that must run on every request, including warm cache hits on `defineWrappedCachedResponseHandler` routes
- Use `createError` for error responses with proper status codes. An error the dashboard branches on has a `code`, and that code comes from a typed catalog (see [Error catalogs](#error-catalogs)), never from a string written at the call site
- Use the `onError` callback for error logging
- Validate query strings with shared Valibot schemas from `shared/schemas/` via `getValidatedQuery(event, (body) => parse(Schema, body))`
- For paginated guild log routes, use stable cache keys that include the guild id, route segment, and `url.search`
- `defineWrappedResponseHandler`/`defineWrappedCachedResponseHandler` reject outdated browser sessions before auth, rate limiting, or cache resolution: `isClientOutdated(event)` imported from `nuxt-skew-protection/server` (the module's own helper, as in its [`isClientOutdated()` example](https://nuxtseo.com/docs/skew-protection/nitro-api/is-client-outdated), which reads the cookie straight off the h3 event) throws a 409 so stale clients never consume quota or read data shaped for a newer server build. The client tells it from any other 409 by its message (`CLIENT_OUTDATED_MESSAGE` in `shared/utils/skew-protection.ts`, read from a clone of the body by `isClientOutdatedResponse()`): a header set before the throw never reaches the browser, since evlog's Nitro error handler builds the response from the error alone and drops `event.res.headers` and `errHeaders`. For the same reason a route rule's `headers` do reach error responses, so no `/api/**` rule may give a route a `max-age`: a browser keeps the 409 (or a 401) for as long as a success, and a tab that reloads onto the new build is answered from its own cache and stays broken. The module comes in through `@nuxtjs/seo`, which hands it `cookie: false` as a default; with that the version cookie is never written and `isClientOutdated()` is always false, so `nuxt.config.ts` sets `skewProtection.cookie` to the module's own cookie options. The cookie is listed in the privacy policy (`app/pages/(marketing)/privacy.vue`)
- `app/plugins/skew-protection.client.ts` is what makes that 409 truthful and actionable, and must not be removed while `skewProtection.updateStrategy` is `"polling"`. `isClientOutdated()` compares the `__nkpv` cookie against the server build id, but that cookie is only written by the module's Nitro middleware on document responses and by `createSkewConnection()` — a plugin that only ships with the `sse`/`ws`/adapter strategies. Marketing routes are prerendered and served statically, so a visitor entering through one keeps whatever build id last rendered an SSR document for them and every `/api/**` call 409s even though the browser runs the current build, unfixable by reloading. The plugin pins the cookie to the running build (via `resolveSkewCookie()`, whose attributes must keep matching the middleware's or the browser stores a second cookie), registers the `app:manifest:update` hook that populates `useSkewProtection().manifest` — otherwise `isAppOutdated` stays false until the lazy, `DeferredMount`-gated prompt mounts — and wraps `globalThis.fetch` to re-check the manifest on a real 409. That wrapper is the only global seam: Nuxt's auto-imported `$fetch` is a const captured from `#build/fetch` before any plugin runs, so replacing `globalThis.$fetch` would miss every existing call site, while `ofetch` resolves `globalThis.fetch` per request
- `app/plugins/stale-build.client.ts` gets a tab out of an older build instead of leaving it failing: a tab left open across a deployment gets the 409 on every `/api/**` call, and the next dashboard section asks for a chunk the server no longer has (Nuxt's own chunk reload only covers router navigations, and `/app` loads its sections with `defineAsyncComponent`). `recover(reason)` (provided as `$staleBuild`) reloads at once when nothing is unsaved (`hasUnsavedEdits()` reads `guild:settings:changes` and `app:antinuke:dirty-policy-cards`; `hasOpenEditor()` also counts an open dialog or a focused field holding text, since several editors keep a draft until their own Save), after waking the waiting service worker so the reload is not served the old build from its precache; with unsaved edits it asks through a toast whose reload keeps them (`persistState`); a reload less than a minute old (`STALE_RELOAD_COOLDOWN_MS`) turns into the toast instead of a loop. Its triggers are the 409 and the return to a tab hidden for 5 minutes or more on a known-outdated build (both in `skew-protection.client.ts`, the second one quiet), `app:chunkError`, and the section loader of `app/pages/app.vue`. Keep new `defineAsyncComponent` loaders that sit outside the router on the same `isChunkLoadError()` check. The pure decisions are in `shared/utils/stale-build.ts`

## h3 v2 conventions

h3 v2 and Nitro v3 still export the h3 v1 helpers, marked `@deprecated`, so TypeScript accepts them and a later h3 major removes them. Lint refuses them in `server/**` and `test/unit/server/**` (`no-restricted-imports` in `vite.config.ts`, `H3_V1_HELPERS`). The error names the replacement.

| Do not import                                                                                        | Write instead                                                       |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `setResponseStatus`, `getResponseStatus`, `getResponseStatusText`                                    | `event.res.status = 201`, `event.res.statusText`                    |
| `setResponseHeader(s)`, `setHeader(s)`, `appendResponseHeader`, `appendHeader`, `defaultContentType` | `event.res.headers.set(name, value)`, `.append(name, value)`        |
| `getRequestHeader(s)`, `getHeader(s)`                                                                | `event.req.headers.get(name)`                                       |
| `getMethod`, `getRequestPath`                                                                        | `event.req.method`, `event.url.pathname`                            |
| `readRawBody`, `readFormData`, `readMultipartFormData`, `getBodyStream`                              | `event.req.text()`, `.formData()`, `.body`                          |
| `sendRedirect(event, to)`, `sendNoContent(event)`                                                    | `return redirect(to, status)`, `return noContent()` from `nitro/h3` |
| `sendStream`, `sendIterable`, `sendWebResponse`, `sendProxy`, `createEventStream`                    | Return the stream, iterable or `Response`; `new EventStream(event)` |

```ts
export default defineWrappedResponseHandler(async (event) => {
	const body = await readBody(event); // current h3 v2 helper, fine
	event.res.headers.set("Cache-Control", "private, no-store");
	event.res.status = 201;
	return created;
});
```

- `readBody`, `readValidatedBody`, `getQuery`, `getRouterParam` and `getRequestURL` are not deprecated. Keep using them.
- A test builds the event with `res: { status: 200, headers: new Headers() }` (or `new H3Event(new Request(url))`) and asserts on `event.res`. It never mocks a response helper.
- A new deprecated helper needs one entry in `H3_V1_HELPERS`. `createError` and `isError` are deprecated too but stay: the error catalogs and `server/early-plugins/evlog-expected-errors.ts` depend on them.

## OpenAPI

Start the dashboard with `pnpm dev`, then export the site API from the same checkout:

```sh
node scripts/export-openapi.mjs http://localhost:3000 > openapi.json
```

The exporter combines Nitro v3's `/_openapi.json` with Better Auth's development-only `/api/auth/open-api/generate-schema`. Nitro reads literal `defineRouteMeta` operations from the dashboard handlers. Better Auth expands its catch-all using the installed provider's endpoint registry. Its own security annotations and feature-dependent endpoints follow the library: for example, the site configures Discord sign-in, and listing an email/password operation does not enable that feature. The dashboard's session cookie names reflect the default configuration.

Each file under `server/api` must have a matching operation. Nitro infers required path parameters; when declaring query parameters, include the path parameters in the same array. The guild member list has a method-neutral filename and is documented as a read via GET. Module development endpoints (Better Auth config and Nuxt component metadata) and the icon resource are outside the dashboard API contract. An upstream bot response with an unknown payload is described by its status. Business rules that depend on guild state or another service remain in the handlers. Keep route metadata in sync with runtime validators when changing a request.

The export is OpenAPI 3.1. Cloudflare Schema Validation uses 3.0 semantics; for example, positional tuples in the settings update and 3.1 null unions need review before gateway import. The exporter writes JSON to stdout. See [Cloudflare schema requirements](https://developers.cloudflare.com/api-shield/security/schema-validation/).

## Telling the bot about a write

The bot caches each guild's settings, rules and automatic channels per process and only drops them after its own writes. A dashboard write runs `notifyGuildSettingsUpdate(tx, guildId, keys)` (`server/database/settings/notify.ts`) in the same database transaction: `pg_notify('guild_settings_update', '{"guildId":…,"keys":[…]}')`, which Postgres delivers to the bot's `LISTEN` only when the transaction commits. `keys` names the flat `GuildData` keys that changed, or `autoModerationRules`, `autoDelete`, `autoMessage` and `autoPurge` for those tables; never values. `Transaction.submit()`, `writeAutoModerationRules()` and `writeAutoChannels()` call it; a new write path must too.

The honeypot relies on it: the bot posts, moves or takes down the honeypot's warning when told that `honeypotChannel`, `honeypotAction` or `honeypotWarning` changed. So `settings.patch` and the settings import first refuse a honeypot the bot could not run (`assertHoneypotIsUsable()`, 422 with a `honeypot-*` code), as `/honeypot setup` would. A new path that writes `honeypotChannel`, `honeypotAction` or `honeypotLogChannel` must call it too.

## Who may write the Anti-Nuke

Only the owner and the users in `antiNukeImmuneUsers` change anything of the Anti-Nuke: an administrator is who the guard is against. Only the owner changes `antiNukeImmuneUsers` and `antiNukeImmuneRoles`. `getAntiNukeWriteDenial()` (`shared/utils/anti-nuke.ts`) decides, and the bot applies the same function to its own commands, menu and settings route.

The decision is made on the immune users the database holds when the write runs, never on the ones the page loaded or the handler read earlier:

- Every write of the Anti-Nuke runs in a transaction that first takes `pg_advisory_xact_lock` for the guild (`lockAntiNuke()`, `server/utils/anti-nuke/write.ts`), then reads the immune users from the table (`fetchAntiNukeImmuneUsers()`), then checks. A write that removes a user from the list commits before the next write reads it, so a user the owner removed meanwhile gets 403.
- `settings.patch` passes `antiNukeWriteCheck()` as the `check` argument of `Transaction.submit()` when a key starts with `antiNuke`; `check` runs first in the transaction. The policy routes (`PUT` and `DELETE …/antinuke/policies/:category`) run `setAntiNukePolicy()` and `restoreAntiNukePolicy()`, which take the same lock.
- A refusal is a 403 `antinuke.NOT_TRUSTED` or `antinuke.OWNER_ONLY`, audited as `guildAudit.SETTINGS_ACCESS_DENIED` (`auditAntiNukeDenial()`).
- A write of a policy tells the bot with the key `antiNukePolicies`, which starts with `antiNuke` and names no column. The settings import cannot carry the Anti-Nuke: its keys are not in `TransferableSettings`, as in the bot's file format.
- The page shows the controls read only, with the reason, to anyone the server would refuse (`useAntiNukeAccess()`). That only decides what the page offers.

## Error catalogs

An error with a `code` is a contract: the client reads it from the response (`error.data.code`) and shows the matching copy. The codes live in typed evlog catalogs in `shared/errors/`, one file per bounded context, so the server and the client import the same constant and a rename is a TypeScript error instead of a silent break.

| File                                   | Catalog                   | Prefix                | Thrown by                                                        |
| -------------------------------------- | ------------------------- | --------------------- | ---------------------------------------------------------------- |
| `shared/errors/anti-nuke.ts`           | `antiNukeErrors`          | `antinuke`            | a write of the Anti-Nuke's settings or policies                  |
| `shared/errors/command-permissions.ts` | `commandPermissionErrors` | `command.permissions` | `PUT …/command-permissions/:command` and its editor requirements |
| `shared/errors/command-rules.ts`       | `commandRuleErrors`       | `command.rules`       | `PUT …/command-rules/:command`                                   |
| `shared/errors/honeypot.ts`            | `honeypotErrors`          | `honeypot`            | a settings change of the honeypot's channels or action           |
| `shared/errors/verification.ts`        | `verificationErrors`      | `verification`        | a settings change of the Verification's roles                    |

- Keys are `UPPER_SNAKE_CASE`, the prefix is `lower.dot.case`, and the wire code is `${prefix}.${KEY}` (`command.permissions.SCOPE_MISSING`). One catalog is one context, one prefix and one file; `test/unit/shared/catalogs.spec.ts` pins the convention.
- Import from `#shared/errors`, whose `index.ts` re-exports every catalog and carries the one `declare module "evlog"` augmentation (`RegisteredErrorCatalogs`) that types `createError({ code })` and `parseError(err).code`. Never put a `declare module` block in a test file.
- Throw the factory: `throw commandRuleErrors.PROTECTED({ why: `${command} is …` })`. A call site overrides `message`, `status`, `why`, `fix`, `internal` and `cause`, never the `code`. A pure check that decides which error to throw returns the factory (`{ error: honeypotErrors.SAME_CHANNEL }`), not a code string.
- The client compares on the constant: `case honeypotErrors.SAME_CHANNEL.code:`. Tests do the same (`expect(error).toMatchObject({ code: honeypotErrors.SAME_CHANNEL.code })`).
- Not catalogued: the refusal codes of the domain classes (`AppealQueueError`, `AutoChannelError`, the verification's `ERROR_RESPONSES` and the like). They are closed unions with an exhaustive `Record<code, [status, message]>` table, so a rename is already a type error, and their `data.code` is part of the composables' result type. Move one into a catalog only together with the client code that reads it.
- A new error for an existing context is one entry in its catalog; a new context is a new file, a new prefix, and a line in `shared/errors/index.ts`. The forbidden-pattern test `error-codes-from-catalogs` fails on a `code` written as a string in `createError()` under `server/`.
- A catalog becomes an npm package only when a second repository needs the same codes; nothing here is shared yet, so they stay in the site.

## Sentry tunnel

The browser SDK sends its envelopes to `POST /api/monitoring` (`tunnel` in `sentry.client.config.ts`, `SENTRY_TUNNEL_PATH`), not to `*.ingest.sentry.io`: ad blockers and Brave Shields drop calls to the ingest, and the feedback with them. The route (`server/api/monitoring.post.ts`) posts the envelope, byte for byte, to Sentry; `decideTunnel()` (`server/utils/sentry/tunnel.ts`) is its pure rule.

- It is no open proxy. The envelope header must name exactly this site's own DSN (`public.sentry.dsn`: same key, host and project), or the answer is 403; a body that is no envelope is 400, one over `SENTRY_TUNNEL_MAX_BYTES` (20 MiB, three feedback images and a message) is 413, a site with no DSN is 503. The target URL is built from our DSN, never from the envelope.
- The route has no rate limit of ours: the limiter writes to KV on every call, and the SDK sends a request for each trace and log. Sentry rate limits the project; `retry-after` and `x-sentry-rate-limits` go back to the SDK.
- `routeRules["/api/monitoring"]` raises the limits of nuxt-security's request size limiter (2 MB, 8 MB for an upload by default), or the feedback images would be refused before the handler. The CSP needs nothing new: the tunnel is `'self'`. Keep the Sentry hosts in `connect-src` until the tunnel has been on beta.
- The server-side SDKs (Node, Worker) do not tunnel.

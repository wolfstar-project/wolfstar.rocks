# Audit logging

Read before adding an audit event or touching the hash chain.

All security-relevant actions are captured via `evlog`'s `log.audit()` pipeline, persisted to `AuditEvent` in PostgreSQL with a tamper-evident SHA-256 hash chain.

## Action Registry

Actions live in typed evlog catalogs, one file per bounded context in `shared/audit/catalogs/`, re-exported by `shared/audit/actions.ts` (which also holds the one `declare module "evlog"` augmentation, `RegisteredAuditCatalogs`). Keys are `UPPER_SNAKE_CASE`, the prefix is `lower.dot.case`, and the stored action is `${prefix}.${KEY}`. `test/unit/shared/catalogs.spec.ts` pins the convention.

| Creator                                        | Action                                    | Emitted When                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `guildAudit.SETTINGS_UPDATE`                   | `guild.SETTINGS_UPDATE`                   | A dashboard write to a guild succeeds: PATCH settings, a settings import, a command rule, an auto-moderation rule (`automodRule.<name>`), an Auto-Delete/Auto-Purge/Auto-Message channel (`<kind>.<channel>`), a join guard rule, a warn threshold, an appeal decision or form, or a member sends an appeal (`appeal.<case>`) |
| `guildAudit.SETTINGS_ACCESS_DENIED`            | `guild.SETTINGS_ACCESS_DENIED`            | `canManage()` throws, a non-owner asks to remove the legacy permission nodes, a manager who does not review the appeals asks to decide one, or the bot keeps a member from appealing (403)                                                                                                                                    |
| `guildAudit.ACCESS_LEGACY_REMOVED`             | `guild.ACCESS_LEGACY_REMOVED`             | `DELETE /api/guilds/:guild/access/legacy` removes at least one legacy permission node                                                                                                                                                                                                                                         |
| `guildAudit.COMMAND_PERMISSIONS_UPDATE`        | `guild.COMMAND_PERMISSIONS_UPDATE`        | `PUT /api/guilds/:guild/command-permissions/:command` writes a command's Discord permissions                                                                                                                                                                                                                                  |
| `guildAudit.COMMAND_PERMISSIONS_ACCESS_DENIED` | `guild.COMMAND_PERMISSIONS_ACCESS_DENIED` | That PUT is refused: the token lacks `applications.commands.permissions.update`, an editor requirement fails, or Discord refuses the change                                                                                                                                                                                   |
| `userAudit.SETTINGS_UPDATE`                    | `user.SETTINGS_UPDATE`                    | PATCH `/api/users/settings` succeeds                                                                                                                                                                                                                                                                                          |
| `authAudit.LOGIN`                              | `auth.LOGIN`                              | Not currently invoked anywhere in server code                                                                                                                                                                                                                                                                                 |
| `authAudit.LOGOUT`                             | `auth.LOGOUT`                             | Not currently invoked anywhere in server code                                                                                                                                                                                                                                                                                 |
| `authAudit.SESSION_REFRESH`                    | `auth.SESSION_REFRESH`                    | Not currently invoked anywhere in server code                                                                                                                                                                                                                                                                                 |
| `authAudit.OAUTH_STATE_INVALID`                | `auth.OAUTH_STATE_INVALID`                | Not currently invoked anywhere in server code                                                                                                                                                                                                                                                                                 |

`command.executed` was an internal action-name constant that nothing emitted and is gone; command history is read from `CommandLog`, not emitted through the audit hash chain. The four `authAudit` actions were wired to the pre-migration `nuxt-auth-utils` OAuth flow (`server/api/auth/discord.get.ts`, `server/utils/oauth-state.ts`); both files were deleted by the better-auth migration (#297) and nothing currently calls these action creators outside their own unit test. `server/middleware/evlog-auth-identify.ts` only identifies the request actor for enrichment — it does not emit audit events. Treat these four as a known gap (dead code or a missing re-wire) rather than assuming login/logout/refresh/CSRF-failure events are being recorded.

### Names stored before the catalogs, and the bot's

`AuditEvent` rows are hash-chained and never rewritten, so every row written before the catalogs keeps its old action (`guild.settings.update`, `guild.settings.access-denied`, `guild.access.legacy-removed`, `guild.command-permissions.update`, `guild.command-permissions.access-denied`). `LEGACY_AUDIT_ACTION_ALIASES` in `shared/audit/actions.ts` maps each to the action it became, `DASHBOARD_AUDIT_STORED_ACTIONS` is what the activity query filters on (current and legacy names), and `resolveDashboardAuditAction()` turns a stored name into the current one before a row reaches the client. The dashboard never emits a legacy name again.

Two of those names are not only history: the bot writes `guild.settings.update` and `guild.settings.access-denied` into the same table today (`vendor/wolfstar/projects/bot/src/lib/database/settings/auditActions.ts`), so those two aliases stay for as long as the bot does. Drop an alias only after checking that neither side still writes the name. The bot also writes `guild.settings.add`, `guild.settings.remove` and `guild.command.execute`; the feed has never listed them, so they have no catalog entry and no alias. Add them to `guildAudit` and to both lists together if the feed should show them.

## Instrumentation Pattern

```ts
import { guildAudit } from "#shared/audit/actions";
import { withAuditMethods, useLogger } from "evlog";

const log = withAuditMethods(useLogger(event));

// Success path
log.audit(
	guildAudit.SETTINGS_UPDATE({
		actor: { type: "user", id: userId, displayName: username },
		target: { type: "guild", id: guildId },
		outcome: "success",
		changes: auditDiff(before, after),
	}),
);

// Denial path (inside try/catch or before throw)
log.audit(
	guildAudit.SETTINGS_ACCESS_DENIED({
		actor: { type: "system", id: "oauth-flow" },
		outcome: "denied",
		reason: result.reason,
	}),
);
```

## Key Files

- `shared/audit/catalogs/` — the typed audit catalogs, one file per context (`guild.ts`, `user.ts`, `auth.ts`)
- `shared/audit/actions.ts` — re-exports the catalogs, the `RegisteredAuditCatalogs` augmentation, `DASHBOARD_AUDIT_ACTIONS` and the legacy aliases
- `shared/audit/envelope.ts` — canonical hash/envelope helpers
- `shared/utils/audit-field-metadata.ts` — field labels and render metadata for dashboard-managed guild settings
- `server/middleware/evlog-auth-identify.ts` — auto-identifies the request actor from the better-auth session via evlog's `createAuthMiddleware()` (`evlog/better-auth`, excludes `/api/auth/**`) so audit enrichers can resolve the actor without each handler calling `log.set({ user })` manually
- `server/utils/audit/postgres-drain.ts` — Postgres sink with hash-chain (P2002 swallowed, P2034 retried 5x)
- `server/utils/audit/actor-bridge.ts` — resolves actor from request context
- `server/utils/audit/patch-to-changes.ts` — converts `auditDiff()` JSON patches into dashboard-friendly change groups
- `server/utils/audit/resolve-members.ts` — resolves Discord guild members for log display with fallback placeholders
- `server/plugins/evlog-drain.ts` — routes audit events to the drain
- `server/plugins/evlog-enrich.ts` — enriches events with UA, trace, and audit context
- `shared/audit/persisted.ts` — reconstructs chain order from `prevHash` linkage (timestamps are not assumed unique) and reports topology problems (forks, cycles, multiple/no roots, unreachable rows, head mismatch) plus hash/link failures
- `scripts/audit-verify.ts` — offline hash-chain verifier run with `pnpm audit:verify`; loads all `AuditEvent` rows and the `AuditChainHead` row, then delegates to `verifyPersistedAuditChain()` in `shared/audit/persisted.ts`

## Dashboard Activity Feed

- `DASHBOARD_AUDIT_ACTIONS` controls which audit actions appear in the dashboard activity feed
- Add new dashboard-visible actions to both their catalog and `DASHBOARD_AUDIT_ACTIONS`
- Keep audit `changes` payloads JSON-serializable; `AuditEnvelope` rejects `BigInt`, `Date`, `Map`, `Set`, circular references, and `undefined` array entries before hashing

# Audit logging

Read before adding an audit event or touching the hash chain.

All security-relevant actions are captured via `evlog`'s `log.audit()` pipeline, persisted to `AuditEvent` in PostgreSQL with a tamper-evident SHA-256 hash chain.

## Action Registry

Actions are `defineAuditAction` one-offs grouped in objects by context (`guildAudit`, `userAudit`, `authAudit`) in `shared/audit/actions.ts`, so call sites read `guildAudit.SETTINGS_UPDATE({ … })` and never write an action string. They are not an evlog catalog (`defineAuditCatalog`) on purpose: a catalog stores `${prefix}.${KEY}` (`guild.settings.update`), but `AuditEvent` is shared with the WolfStar bot, which filters its own feed by, and writes, `guild.settings.update` and the other names below. Renaming them here would split one hash-chained table into two vocabularies and hide each side's rows from the other. Errors have no such table, so they use catalogs (see `docs/arch/server-api.md`).

| Creator                                        | Action                                    | Emitted When                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `guildAudit.SETTINGS_UPDATE`                   | `guild.settings.update`                   | A dashboard write to a guild succeeds: PATCH settings, a settings import, a command rule, an auto-moderation rule (`automodRule.<name>`), an Auto-Delete/Auto-Purge/Auto-Message channel (`<kind>.<channel>`), a policy of the Anti-Nuke (`antiNukePolicy.<category>`), a rule of the Verification (`verificationRule.<name>`), its stages (`verificationStage.<name>`, `verification.order`) or its message (`verification.message`), a warn threshold, an appeal decision or form, or a member sends an appeal (`appeal.<case>`) |
| `guildAudit.SETTINGS_ACCESS_DENIED`            | `guild.settings.access-denied`            | `canManage()` throws, a non-owner asks to remove the legacy permission nodes, a manager who does not review the appeals asks to decide one, or the bot keeps a member from appealing (403)                                                                                                                                                                                                                                                                                                                                         |
| `guildAudit.ACCESS_LEGACY_REMOVED`             | `guild.access.legacy-removed`             | `DELETE /api/guilds/:guild/access/legacy` removes at least one legacy permission node                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `guildAudit.COMMAND_PERMISSIONS_UPDATE`        | `guild.command-permissions.update`        | `PUT /api/guilds/:guild/command-permissions/:command` writes a command's Discord permissions                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `guildAudit.COMMAND_PERMISSIONS_ACCESS_DENIED` | `guild.command-permissions.access-denied` | That PUT is refused: the token lacks `applications.commands.permissions.update`, an editor requirement fails, or Discord refuses the change                                                                                                                                                                                                                                                                                                                                                                                        |
| `userAudit.SETTINGS_UPDATE`                    | `user.settings.update`                    | PATCH `/api/users/settings` succeeds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `authAudit.LOGIN`                              | `user.login`                              | Not currently invoked anywhere in server code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `authAudit.LOGOUT`                             | `user.logout`                             | Not currently invoked anywhere in server code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `authAudit.SESSION_REFRESH`                    | `session.refresh`                         | Not currently invoked anywhere in server code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `authAudit.OAUTH_STATE_INVALID`                | `oauth.state.invalid`                     | Not currently invoked anywhere in server code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

`command.executed` was an internal action-name constant that nothing emitted and is gone; command history is read from `CommandLog`, not emitted through the audit hash chain. The four `authAudit` actions were wired to the pre-migration `nuxt-auth-utils` OAuth flow (`server/api/auth/discord.get.ts`, `server/utils/oauth-state.ts`); both files were deleted by the better-auth migration (#297) and nothing currently calls these action creators outside their own unit test. `server/middleware/evlog-auth-identify.ts` only identifies the request actor for enrichment — it does not emit audit events. Treat these four as a known gap (dead code or a missing re-wire) rather than assuming login/logout/refresh/CSRF-failure events are being recorded.

### Names the bot writes too

`vendor/wolfstar/projects/bot/src/lib/database/settings/auditActions.ts` writes `guild.settings.update` and `guild.settings.access-denied` into the same table, and also `guild.settings.add`, `guild.settings.remove` and `guild.command.execute`, which the dashboard feed has never listed. A new dashboard action follows the same rule: pick its stored name with the bot in view, and add the bot's filter first if the bot's feed should list it.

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

- `shared/audit/actions.ts` — the audit actions (`guildAudit`, `userAudit`, `authAudit`) and `DASHBOARD_AUDIT_ACTIONS`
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
- Add new dashboard-visible actions to `guildAudit`; `DASHBOARD_AUDIT_ACTIONS` is derived from it
- Keep audit `changes` payloads JSON-serializable; `AuditEnvelope` rejects `BigInt`, `Date`, `Map`, `Set`, circular references, and `undefined` array entries before hashing

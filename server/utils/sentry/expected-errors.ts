import type { ErrorEvent, EventHint } from "@sentry/nuxt";
import { EvlogError } from "evlog";
import { isError } from "nitro/h3";
import { isNuxtError } from "nuxt/server";

/** The HTTP errors the app raises on purpose. */
export const EXPECTED_HTTP_STATUSES: ReadonlySet<number> = new Set([400, 401, 403, 404, 409, 429]);

/**
 * Whether the app answered with this error on purpose: a refusal made with
 * h3's, evlog's or Nuxt's `createError()`, with an expected status.
 *
 * h3 wraps every error that is not its own `HTTPError` before Nitro's `error`
 * hook sees it, and flags the wrapper `unhandled`. evlog's errors are wrapped
 * too, so a wrapper counts only when its cause is one. A foreign error with a
 * client status, such as an ofetch error from the bot API, stays an error.
 */
export function isRefusal(error: unknown): boolean {
	if (!isError(error) || !EXPECTED_HTTP_STATUSES.has(error.status)) return false;
	return (
		error.unhandled !== true || EvlogError.isEvlogError(error.cause) || isNuxtError(error.cause)
	);
}

/**
 * Sentry's `beforeSend` for the server: drops the refusals the app makes on
 * purpose (see {@link isRefusal}). Shared by Node's SDK
 * (`sentry.server.config.ts`) and the Worker's (`server/cloudflare/sentry.ts`).
 */
export function dropExpectedHttpErrors(event: ErrorEvent, hint: EventHint): ErrorEvent | null {
	return isRefusal(hint.originalException) ? null : event;
}

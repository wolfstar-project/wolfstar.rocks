/**
 * The route the browser SDK sends its envelopes to (`tunnel` of `Sentry.init`),
 * so the request stays on our own domain: ad blockers and Brave Shields drop
 * calls to `*.ingest.sentry.io`, and with them the feedback and the errors.
 */
export const SENTRY_TUNNEL_PATH = "/api/monitoring";

/**
 * The largest envelope the tunnel takes: three feedback images of 5 MiB
 * (`FEEDBACK_MAX_ATTACHMENTS`, `FEEDBACK_MAX_ATTACHMENT_BYTES`) and the
 * message, with room for a Replay segment.
 */
export const SENTRY_TUNNEL_MAX_BYTES = 20 * 1024 * 1024;

import type { TunnelRefusal } from "#server/utils/sentry/tunnel";
import { decideTunnel, forwardEnvelope } from "#server/utils/sentry/tunnel";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { SENTRY_TUNNEL_MAX_BYTES } from "#shared/utils/sentry-tunnel";
import { createError, useLogger } from "evlog";
import { defineRouteMeta } from "nitro";
import { setResponseHeader } from "nitro/h3";
import { getRequestIP, setResponseStatus, useRuntimeConfig } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "postMonitoring",
		description:
			"`POST /api/monitoring`: the tunnel of the browser's Sentry SDK. Takes a Sentry envelope whose header names this site's own DSN and posts it, unchanged, to Sentry, so ad blockers that drop `*.ingest.sentry.io` do not drop feedback and errors. Answers with Sentry's status and its `retry-after` and `x-sentry-rate-limits` headers. Refusals: 400 not an envelope, 403 another DSN, 413 over 20 MiB, 503 the site has no DSN.",
		requestBody: {
			required: true,
			content: { "application/x-sentry-envelope": { schema: { type: "string" } } },
		},
		responses: {
			"200": { description: "Sentry took the envelope" },
			"400": { description: "Bad Request" },
			"403": { description: "Forbidden" },
			"413": { description: "Payload Too Large" },
			"429": { description: "Sentry rate limits this project" },
			"502": { description: "Sentry could not be reached" },
			"503": { description: "Service Unavailable" },
		},
	},
});

const REFUSALS: Record<TunnelRefusal, { status: number; message: string }> = {
	"not-configured": { status: 503, message: "Error reporting is not set up on this site." },
	"malformed": { status: 400, message: "The body is not a Sentry envelope." },
	"foreign-dsn": { status: 403, message: "The envelope is not for this site's Sentry project." },
	"too-large": { status: 413, message: "The envelope is too large." },
};

/**
 * `POST /api/monitoring`: the tunnel of the browser's Sentry SDK. It is no open
 * proxy: the envelope must name this site's own DSN, and the destination is
 * built from that DSN, never from the request. No rate limit of ours: the
 * limiter writes to KV on every call, which an SDK that sends a request for each
 * trace and log would turn into the busiest key of the site; Sentry rate limits
 * the project and the answer is passed on.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { dsn } = useRuntimeConfig().public.sentry;
		// Refuse by the declared size first, so a large body is never read.
		if (Number(event.req.headers.get("content-length") ?? 0) > SENTRY_TUNNEL_MAX_BYTES) {
			throw createError(REFUSALS["too-large"]);
		}
		const body = new Uint8Array(await event.req.arrayBuffer());

		const decision = decideTunnel(body, dsn, SENTRY_TUNNEL_MAX_BYTES);
		if (decision._tag === "Refuse") {
			throw createError(REFUSALS[decision.reason]);
		}

		const answer = await forwardEnvelope(
			fetch,
			decision.url,
			body,
			getRequestIP(event, { xForwardedFor: true }),
		);
		useLogger(event).set({ sentryTunnel: { status: answer.status, bytes: body.length } });
		for (const [name, value] of Object.entries(answer.headers)) {
			setResponseHeader(event, name, value);
		}
		setResponseStatus(event, answer.status);
		return "";
	},
	{
		auth: false,
		rateLimit: { enabled: false },
		onError(log, error) {
			log.error(error);
		},
	},
);

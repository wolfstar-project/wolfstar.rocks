/**
 * The pure core of the Sentry tunnel (`server/api/monitoring.post.ts`): decides
 * where an envelope from the browser may go. It never takes the destination
 * from the envelope, only from our own DSN, so the route cannot be used to
 * reach another host or another Sentry project.
 */

/** The three parts of a Sentry DSN that make up its ingest URL and its key. */
export interface SentryDsnParts {
	key: string;
	host: string;
	projectId: string;
}

export type TunnelRefusal =
	/** The site has no DSN, so there is nothing to forward to. */
	| "not-configured"
	/** The body is not an envelope: no JSON header, or no DSN in it. */
	| "malformed"
	/** The envelope names another DSN than ours. */
	| "foreign-dsn"
	| "too-large";

export type TunnelDecision =
	| { _tag: "Forward"; url: string }
	| { _tag: "Refuse"; reason: TunnelRefusal };

/** An envelope header is one short JSON line; a longer one is not Sentry's. */
const MAX_HEADER_BYTES = 16 * 1024;
const NEWLINE = 0x0A;
const decoder = new TextDecoder();

/** Reads `https://<key>@<host>/<project>`, the form Sentry gives; anything else is `undefined`. */
export function parseSentryDsn(dsn: string): SentryDsnParts | undefined {
	let url: URL;
	try {
		url = new URL(dsn);
	} catch {
		// Not a URL at all: not a DSN.
		return undefined;
	}
	const projectId = url.pathname.replace(/^\/+/, "");
	if (url.protocol !== "https:" || !url.username || !url.host || !/^\d+$/.test(projectId)) {
		return undefined;
	}
	return { key: url.username, host: url.host, projectId };
}

/** The `dsn` the envelope's first line (its header) names, if it has one. */
function readEnvelopeDsn(body: Uint8Array): string | undefined {
	const end = body.indexOf(NEWLINE);
	const header = body.subarray(0, end === -1 ? body.length : end);
	if (header.length === 0 || header.length > MAX_HEADER_BYTES) {
		return undefined;
	}
	try {
		const parsed: unknown = JSON.parse(decoder.decode(header));
		if (typeof parsed !== "object" || parsed === null) {
			return undefined;
		}
		const { dsn } = parsed as { dsn?: unknown };
		return typeof dsn === "string" ? dsn : undefined;
	} catch {
		// The header is not JSON: not an envelope.
		return undefined;
	}
}

/**
 * Decides what to do with an envelope the browser posted. It is forwarded only
 * when its header names exactly our DSN (same key, host and project); the
 * target URL is built from our DSN, never from the envelope.
 */
export function decideTunnel(
	body: Uint8Array,
	ownDsn: string | undefined,
	maxBytes: number,
): TunnelDecision {
	const own = ownDsn ? parseSentryDsn(ownDsn) : undefined;
	if (!own) {
		return { _tag: "Refuse", reason: "not-configured" };
	}
	if (body.length > maxBytes) {
		return { _tag: "Refuse", reason: "too-large" };
	}

	const named = readEnvelopeDsn(body);
	const claimed = named ? parseSentryDsn(named) : undefined;
	if (!claimed) {
		return { _tag: "Refuse", reason: "malformed" };
	}
	if (
		claimed.key !== own.key ||
		claimed.host !== own.host ||
		claimed.projectId !== own.projectId
	) {
		return { _tag: "Refuse", reason: "foreign-dsn" };
	}
	return { _tag: "Forward", url: `https://${own.host}/api/${own.projectId}/envelope/` };
}

/** What Sentry answered, for the browser SDK to read: its status and the headers that rate-limit it. */
export interface TunnelAnswer {
	status: number;
	headers: Record<string, string>;
}

/** The two answers of Sentry the SDK reads: when to retry, and which categories to hold back. */
const RELAYED_HEADERS = ["retry-after", "x-sentry-rate-limits"] as const;
const FORWARD_TIMEOUT_MS = 8000;

/**
 * Posts the envelope, byte for byte (feedback attachments are binary), to the
 * ingest. Sentry's rate limit headers go back, so the SDK holds back as it
 * would when it talks to Sentry itself. Network failure is a 502.
 */
export async function forwardEnvelope(
	fetcher: typeof fetch,
	url: string,
	body: Uint8Array,
	clientIp: string | undefined,
): Promise<TunnelAnswer> {
	const headers = new Headers({ "content-type": "application/x-sentry-envelope" });
	// Without it every event would carry the address of our own server.
	if (clientIp) {
		headers.set("x-forwarded-for", clientIp);
	}

	let response: Response;
	try {
		response = await fetcher(url, {
			method: "POST",
			headers,
			body: body as BodyInit,
			signal: AbortSignal.timeout(FORWARD_TIMEOUT_MS),
		});
	} catch {
		// A timeout or a refused connection: the SDK keeps the envelope's outcome as a failed send.
		return { status: 502, headers: {} };
	}

	const relayed: Record<string, string> = {};
	for (const name of RELAYED_HEADERS) {
		const value = response.headers.get(name);
		if (value) {
			relayed[name] = value;
		}
	}
	// A 5xx of Sentry is ours to report as a bad gateway, not as our own failure.
	return { status: response.status >= 500 ? 502 : response.status, headers: relayed };
}

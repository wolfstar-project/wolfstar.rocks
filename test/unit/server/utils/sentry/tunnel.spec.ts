import { decideTunnel, forwardEnvelope, parseSentryDsn } from "#server/utils/sentry/tunnel";
import { describe, expect, it, vi } from "vitest";

const OWN = "https://abc123@o42.ingest.us.sentry.io/777";
const MAX = 1024 * 1024;

const encoder = new TextEncoder();

/** An envelope as the SDK writes it: header, then item header and payload lines. */
interface EnvelopeHeader {
	dsn?: string;
	event_id?: string;
	host?: string;
}

function envelope(
	header: EnvelopeHeader,
	payload: Uint8Array = encoder.encode('{"message":"hi"}'),
) {
	const head = encoder.encode(`${JSON.stringify(header)}\n{"type":"feedback"}\n`);
	const out = new Uint8Array(head.length + payload.length);
	out.set(head);
	out.set(payload, head.length);
	return out;
}

describe("parseSentryDsn", () => {
	it("reads the key, the host and the project of a DSN", () => {
		expect(parseSentryDsn(OWN)).toEqual({
			key: "abc123",
			host: "o42.ingest.us.sentry.io",
			projectId: "777",
		});
	});

	it.each([
		"not a url",
		"http://abc123@o42.ingest.us.sentry.io/777",
		"https://o42.ingest.us.sentry.io/777",
		"https://abc123@o42.ingest.us.sentry.io/",
		"https://abc123@o42.ingest.us.sentry.io/project",
	])("refuses %s", (dsn) => {
		expect(parseSentryDsn(dsn)).toBeUndefined();
	});
});

describe("decideTunnel", () => {
	it("forwards an envelope for our DSN to the ingest built from our DSN", () => {
		expect(decideTunnel(envelope({ dsn: OWN }), OWN, MAX)).toEqual({
			_tag: "Forward",
			url: "https://o42.ingest.us.sentry.io/api/777/envelope/",
		});
	});

	it("forwards an envelope that carries binary attachments after the header", () => {
		const png = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0A, 0x00, 0xFF]);
		expect(decideTunnel(envelope({ dsn: OWN }, png), OWN, MAX)._tag).toBe("Forward");
	});

	it("never sends an envelope for another project, host or key", () => {
		for (const dsn of [
			"https://abc123@o42.ingest.us.sentry.io/778",
			"https://abc123@attacker.example/777",
			"https://other@o42.ingest.us.sentry.io/777",
		]) {
			expect(decideTunnel(envelope({ dsn }), OWN, MAX)).toEqual({
				_tag: "Refuse",
				reason: "foreign-dsn",
			});
		}
	});

	it("builds the URL from our DSN even when the envelope names a host", () => {
		const decision = decideTunnel(envelope({ dsn: OWN, host: "attacker.example" }), OWN, MAX);
		expect(decision).toEqual({
			_tag: "Forward",
			url: "https://o42.ingest.us.sentry.io/api/777/envelope/",
		});
	});

	it.each([
		["a body with no DSN in its header", envelope({ event_id: "x" })],
		["a header that is not JSON", encoder.encode("hello\nworld")],
		["an empty body", new Uint8Array(0)],
		["a header that is not an object", encoder.encode("[1,2]\n")],
		["a header of a DSN that is not a DSN", envelope({ dsn: "nope" })],
	])("refuses %s as malformed", (_name, body) => {
		expect(decideTunnel(body, OWN, MAX)).toEqual({ _tag: "Refuse", reason: "malformed" });
	});

	it("refuses an envelope over the limit before reading it", () => {
		expect(decideTunnel(envelope({ dsn: OWN }), OWN, 10)).toEqual({
			_tag: "Refuse",
			reason: "too-large",
		});
	});

	it.each([undefined, "", "not a dsn"])("refuses everything while the site has DSN %j", (dsn) => {
		expect(decideTunnel(envelope({ dsn: OWN }), dsn, MAX)).toEqual({
			_tag: "Refuse",
			reason: "not-configured",
		});
	});
});

describe("forwardEnvelope", () => {
	const url = "https://o42.ingest.us.sentry.io/api/777/envelope/";

	it("posts the bytes unchanged, with the visitor's address, and returns the answer", async () => {
		const body = envelope({ dsn: OWN }, new Uint8Array([0, 1, 2, 255]));
		const fetcher = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));

		const answer = await forwardEnvelope(fetcher, url, body, "203.0.113.9");

		expect(answer.status).toBe(200);
		expect(answer.headers.get("retry-after")).toBeNull();
		const [calledUrl, init] = fetcher.mock.calls[0] ?? [];
		expect(calledUrl).toBe(url);
		expect(init?.method).toBe("POST");
		expect(init?.body).toBe(body);
		const sent = new Headers(init?.headers);
		expect(sent.get("content-type")).toBe("application/x-sentry-envelope");
		expect(sent.get("x-forwarded-for")).toBe("203.0.113.9");
	});

	it("hands Sentry's rate limit back, so the SDK holds off as it would on its own", async () => {
		const fetcher = async () =>
			new Response(null, {
				status: 429,
				headers: {
					"retry-after": "30",
					"x-sentry-rate-limits": "30:feedback:key",
					"x-other": "1",
				},
			});

		const answer = await forwardEnvelope(
			fetcher as typeof fetch,
			url,
			new Uint8Array(1),
			undefined,
		);

		expect(answer.status).toBe(429);
		expect(answer.headers.get("retry-after")).toBe("30");
		expect(answer.headers.get("x-sentry-rate-limits")).toBe("30:feedback:key");
		expect(answer.headers.get("x-other")).toBeNull();
	});

	it("answers 502 when Sentry fails or cannot be reached", async () => {
		const down = async () => new Response(null, { status: 503 });
		const refused = async () => {
			throw new TypeError("fetch failed");
		};
		for (const fetcher of [down, refused]) {
			const answer = await forwardEnvelope(
				fetcher as typeof fetch,
				url,
				new Uint8Array(1),
				undefined,
			);
			expect(answer.status).toBe(502);
		}
	});
});

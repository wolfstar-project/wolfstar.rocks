import type { ErrorEvent } from "@sentry/nuxt";
import { createError as createEvlogError } from "evlog";
import { HTTPError, createError as createH3Error } from "h3";
import { describe, expect, it } from "vitest";
import { dropExpectedHttpErrors } from "~~/server/utils/sentry/expected-errors";

/** What h3 v2 hands Nitro's `error` hook for a thrown error that is not an `HTTPError`. */
function asNormalized(error: Error): HTTPError {
	const normalized = new HTTPError(error);
	normalized.unhandled = true;
	return normalized;
}

const event: ErrorEvent = { type: undefined };

function send(error: unknown): ErrorEvent | null {
	return dropExpectedHttpErrors(event, { originalException: error });
}

describe("dropExpectedHttpErrors", () => {
	// WOLFSTAR-ROCKS-7W (skew guard 409) and WOLFSTAR-ROCKS-7Y (Discord 429).
	it("drops a refusal made with evlog's createError", () => {
		for (const status of [401, 403, 404, 409, 429]) {
			expect(send(asNormalized(createEvlogError({ message: "refused", status })))).toBeNull();
		}
	});

	it("drops a refusal made with h3's createError", () => {
		expect(send(createH3Error({ status: 404, message: "Not found" }))).toBeNull();
	});

	it("sends a server failure made with evlog's createError", () => {
		expect(send(asNormalized(createEvlogError({ message: "broke", status: 500 })))).toBe(event);
	});

	// An upstream failure that only looks like a 404 (an ofetch error from the
	// bot API, normalized by h3) is not a refusal the app made.
	it("sends a foreign error with a client status", () => {
		const upstream = Object.assign(new Error("bot API 404"), { statusCode: 404 });
		expect(send(asNormalized(upstream))).toBe(event);
	});

	it("sends an error that is no HTTP error", () => {
		expect(send(new TypeError("x is undefined"))).toBe(event);
	});
});

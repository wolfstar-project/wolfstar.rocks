import {
	CLIENT_OUTDATED_MESSAGE,
	DEFAULT_SKEW_COOKIE_MAX_AGE,
	DEFAULT_SKEW_COOKIE_NAME,
	isClientOutdatedResponse,
	resolveSkewCookie,
} from "#shared/utils/skew-protection";
import { describe, expect, it } from "vitest";

describe("resolveSkewCookie", () => {
	it("falls back to the module's own defaults when nothing is configured", () => {
		expect(resolveSkewCookie()).toEqual({
			name: DEFAULT_SKEW_COOKIE_NAME,
			options: {
				domain: undefined,
				maxAge: DEFAULT_SKEW_COOKIE_MAX_AGE,
				path: "/",
				sameSite: "lax",
				secure: undefined,
			},
		});
	});

	it("keeps the attributes the Nitro middleware writes so the cookie is overwritten", () => {
		const { name, options } = resolveSkewCookie({
			name: "__nkpv_pro",
			path: "/pro",
			maxAge: 60,
			sameSite: "strict",
			domain: "wolfstar.rocks",
			secure: true,
		});

		expect(name).toBe("__nkpv_pro");
		expect(options).toEqual({
			domain: "wolfstar.rocks",
			maxAge: 60,
			path: "/pro",
			sameSite: "strict",
			secure: true,
		});
	});

	it("narrows an unrecognized sameSite string to lax", () => {
		// Nuxt generates `sameSite` as a plain `string` in the runtime config types.
		expect(resolveSkewCookie({ sameSite: "not-a-policy" }).options.sameSite).toBe("lax");
	});

	it("keeps a falsy maxAge of 0 instead of substituting the default", () => {
		expect(resolveSkewCookie({ maxAge: 0 }).options.maxAge).toBe(0);
	});
});

describe("isClientOutdatedResponse", () => {
	function response(status: number, body: unknown) {
		return new Response(JSON.stringify(body), { status });
	}

	it("detects the 409 the wrapped handler sends to a stale client", async () => {
		const outdated = response(409, { message: CLIENT_OUTDATED_MESSAGE, status: 409 });

		expect(await isClientOutdatedResponse(outdated)).toBe(true);
		// The caller still gets a body it can read.
		expect(await outdated.json()).toMatchObject({ message: CLIENT_OUTDATED_MESSAGE });
	});

	it("ignores an unrelated 409", async () => {
		expect(await isClientOutdatedResponse(response(409, { message: "Stale write" }))).toBe(
			false,
		);
	});

	it("ignores a 409 whose body is not JSON", async () => {
		expect(await isClientOutdatedResponse(new Response("conflict", { status: 409 }))).toBe(
			false,
		);
	});

	it("ignores the message on a non-409 response", async () => {
		expect(
			await isClientOutdatedResponse(response(200, { message: CLIENT_OUTDATED_MESSAGE })),
		).toBe(false);
	});
});

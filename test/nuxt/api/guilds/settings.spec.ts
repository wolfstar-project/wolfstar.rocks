/**
 * Contract tests for guild settings endpoints.
 *
 * Real handlers:
 *  - `server/api/guilds/[guild]/settings.get.ts`
 *  - `server/api/guilds/[guild]/settings.patch.ts`
 *
 * Auth:       `defineWrappedResponseHandler(…, { auth: true })`
 * DB deps:    `readSettings`, `serializeSettings`, `writeSettingsTransaction`,
 *             `coerceBigIntFields`
 *
 * ## GET /api/guilds/:guild/settings
 * - 401 unauthenticated
 * - 200 authenticated → serialized settings shape
 *
 * ## PATCH /api/guilds/:guild/settings
 * - 401 unauthenticated
 * - 400 when body is absent (no Content-Type set by client)
 * - 200 for a valid authenticated PATCH
 *
 * ## Note on body parsing
 * The handlers use the presence of a `Content-Type: application/json`
 * header as a proxy for a body: `ofetch` sets it only when `body` is a non-null object,
 * so "no Content-Type" reliably means "no body was sent". Field-level validation
 * (empty `data` array, etc.) is covered by real handler unit tests, not here.
 */

import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { FIXTURE_SERIALIZED_SETTINGS } from "~~/test/nuxt/api/_fixtures";
import { GUILD_ID, authHeaders, requireTestSession } from "~~/test/nuxt/api/_helpers";
import { errorResponse, server } from "~~/test/nuxt/msw";

const SETTINGS_URL = `/api/guilds/${GUILD_ID}/settings`;

// GET mock
server.use(
	http.get(SETTINGS_URL, ({ request }) => {
		requireTestSession(request);
		return HttpResponse.json(FIXTURE_SERIALIZED_SETTINGS);
	}),
	// PATCH mock: Content-Type header presence stands for the body.
	//   "Content-Type: application/json" → ofetch sent a non-null body  → 200
	//   no Content-Type                  → ofetch sent undefined/null    → 400
	http.patch(SETTINGS_URL, ({ request }) => {
		requireTestSession(request);

		const contentType = request.headers.get("content-type") ?? "";
		if (!contentType.includes("application/json")) {
			return errorResponse({
				message: "Invalid request body or missing data",
				status: 400,
				statusMessage: "Bad Request",
			});
		}

		// Return fixture settings unchanged; the real handler's field-level
		// validation and merge logic is covered by unit tests, not here.
		return HttpResponse.json(FIXTURE_SERIALIZED_SETTINGS);
	}),
);

describe(`GET ${SETTINGS_URL}`, () => {
	describe("authentication", () => {
		it("returns 401 when no auth header is present", async () => {
			const err = await $fetch(SETTINGS_URL).catch((e: unknown) => e);
			expect((err as { statusCode?: number }).statusCode).toBe(401);
		});

		it("returns 200 when auth header is present", async () => {
			const res = await $fetch.raw(SETTINGS_URL, { headers: authHeaders() });
			expect(res.status).toBe(200);
		});
	});

	describe("response shape", () => {
		it("returns the serialized settings object", async () => {
			const data = await $fetch<typeof FIXTURE_SERIALIZED_SETTINGS>(SETTINGS_URL, {
				headers: authHeaders(),
			});
			expect(data).toMatchObject({
				language: expect.any(String),
				modulesAutomod: expect.any(Boolean),
			});
		});

		it("includes admin and moderator role arrays", async () => {
			const data = await $fetch<typeof FIXTURE_SERIALIZED_SETTINGS>(SETTINGS_URL, {
				headers: authHeaders(),
			});
			expect(Array.isArray(data.rolesAdmin)).toBe(true);
			expect(Array.isArray(data.rolesModerator)).toBe(true);
		});
	});
});

describe(`PATCH ${SETTINGS_URL}`, () => {
	describe("authentication", () => {
		it("returns 401 when no auth header is present", async () => {
			const err = await $fetch(SETTINGS_URL, { method: "PATCH" }).catch((e: unknown) => e);
			expect((err as { statusCode?: number }).statusCode).toBe(401);
		});
	});

	describe("validation", () => {
		it("returns 400 when body is missing (no Content-Type)", async () => {
			// ofetch omits Content-Type when body is undefined
			const err = await $fetch(SETTINGS_URL, {
				body: undefined,
				headers: authHeaders(),
				method: "PATCH",
			}).catch((e: unknown) => e);
			expect((err as { statusCode?: number }).statusCode).toBe(400);
		});
	});

	describe("happy path – 200", () => {
		it("returns 200 for an authenticated PATCH with a body", async () => {
			const res = await $fetch.raw(SETTINGS_URL, {
				body: { data: [["language", "fr-FR"]] },
				headers: authHeaders(),
				method: "PATCH",
			});
			expect(res.status).toBe(200);
		});

		it("returns the serialized settings shape on success", async () => {
			const data = await $fetch<typeof FIXTURE_SERIALIZED_SETTINGS>(SETTINGS_URL, {
				body: { data: [["language", "en-GB"]] },
				headers: authHeaders(),
				method: "PATCH",
			});
			expect(data).toMatchObject({
				language: expect.any(String),
				modulesAutomod: expect.any(Boolean),
			});
		});
	});
});

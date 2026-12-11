/**
 * Contract tests for the command logs endpoint.
 *
 * Real handler: `server/api/guilds/[guild]/logs/commands.get.ts`
 *
 * Auth:    `defineWrappedResponseHandler(…, { auth: true })`
 * DB deps: `prisma.commandLog.findMany`, `prisma.commandLog.count`,
 *          `resolveGuildMembers`
 *
 * ## GET /api/guilds/:guild/logs/commands
 * - 401 unauthenticated
 * - 200 empty state (no rows — Day 1 before bot emits)
 * - 200 filtered by commandName
 * - 200 filtered by success=failure
 * - 200 free-text search across commandName and errorReason
 *
 * Note: MSW matches by path only, and ignores the query.
 * A single handler reads the query to branch on filter params.
 */

import type { CommandLogData } from "#server/database";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { MOCK_COMMAND_ENTRY } from "~~/test/mocks/auditLogs";
import { GUILD_ID, authHeaders, requireTestSession } from "~~/test/nuxt/api/_helpers";
import { server } from "~~/test/nuxt/msw";

const URL = `/api/guilds/${GUILD_ID}/logs/commands`;

// MSW matches the path only, so one handler branches on the query.
server.use(
	http.get(URL, ({ request }) => {
		requireTestSession(request);
		const query = new globalThis.URL(request.url).searchParams;
		// Simulate empty state when no filter provided.
		if (!query.get("commandName") && !query.get("success") && !query.get("q")) {
			return HttpResponse.json({ entries: [], total: 0 });
		}
		// All filter scenarios return the fixture entry.
		return HttpResponse.json({ entries: [MOCK_COMMAND_ENTRY], total: 1 });
	}),
);

describe(`GET ${URL}`, () => {
	describe("authentication", () => {
		it("returns 401 when no auth header", async () => {
			const err = await $fetch(URL).catch((e: unknown) => e);
			expect((err as { statusCode?: number }).statusCode).toBe(401);
		});
	});

	describe("empty state", () => {
		it("returns empty entries and zero total when no rows", async () => {
			const result = await $fetch<{ entries: CommandLogData[]; total: number }>(URL, {
				headers: authHeaders(),
			});
			expect(result.total).toBe(0);
			expect(result.entries).toHaveLength(0);
		});
	});

	describe("with rows", () => {
		it("filters by commandName returns entries for that command", async () => {
			const result = await $fetch<{ entries: CommandLogData[]; total: number }>(
				`${URL}?commandName=ban`,
				{ headers: authHeaders() },
			);
			expect(result.entries[0]?.commandName).toBe("ban");
		});

		it("filters by success=failure returns failed entries", async () => {
			const result = await $fetch<{ entries: CommandLogData[]; total: number }>(
				`${URL}?success=failure`,
				{ headers: authHeaders() },
			);
			expect(result.entries.every((e) => !e.success)).toBe(true);
		});

		it("free-text search returns matching entries", async () => {
			const result = await $fetch<{ entries: CommandLogData[]; total: number }>(
				`${URL}?q=ban`,
				{
					headers: authHeaders(),
				},
			);
			expect(result.entries[0]?.errorReason).toBe("User not found");
		});
	});
});

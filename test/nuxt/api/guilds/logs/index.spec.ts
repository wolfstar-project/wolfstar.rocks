import type { DashboardAuditEntry } from "#shared/types/audit-log";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { MOCK_AUDIT_ENTRY } from "~~/test/mocks/auditLogs";
import { GUILD_ID, authHeaders, requireTestSession } from "~~/test/nuxt/api/_helpers";
import { server } from "~~/test/nuxt/msw";

const LOGS_URL = `/api/guilds/${GUILD_ID}/logs`;

// MSW matches the path alone, so this handler also answers the filtered URL.
server.use(
	http.get(LOGS_URL, ({ request }) => {
		requireTestSession(request);
		return HttpResponse.json({ entries: [MOCK_AUDIT_ENTRY], total: 1 });
	}),
);

const ACTOR_FILTER_URL = `${LOGS_URL}?actorId=987654321098765432`;

describe(`GET ${LOGS_URL}`, () => {
	describe("authentication", () => {
		it("returns 401 when no auth header", async () => {
			const err = await $fetch(LOGS_URL).catch((e: unknown) => e);
			expect((err as { statusCode?: number }).statusCode).toBe(401);
		});
	});

	describe("happy path", () => {
		it("returns entries and total", async () => {
			const result = await $fetch<{ entries: DashboardAuditEntry[]; total: number }>(
				LOGS_URL,
				{
					headers: authHeaders(),
				},
			);
			expect(result.total).toBe(1);
			expect(result.entries[0]?.action).toBe("guild.settings.update");
		});

		it("filters by actorId", async () => {
			const result = await $fetch<{ entries: DashboardAuditEntry[]; total: number }>(
				ACTOR_FILTER_URL,
				{
					headers: authHeaders(),
				},
			);
			expect(result.entries[0]?.member.user.id).toBe("987654321098765432");
		});
	});
});

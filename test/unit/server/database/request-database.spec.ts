import { describe, expect, it, vi } from "vitest";

// Nitro keeps the request's context behind a weak reference, so it can be gone
// by the time a refresh that outlived the response reads the database.
vi.mock("nitro/context", () => ({
	useRequest: () => {
		throw new Error("Nitro request context is not available");
	},
}));

import type { Database } from "#server/database/prisma";
import { requestScopedDatabase, withPinnedDatabase } from "#server/database/prisma";

// A stand-in for the request's client: only `orm` is read, so it carries a marker there.
const pinned: Database = Object.assign(Object.create(null), { orm: "pinned" });

describe("requestScopedDatabase", () => {
	it("fails where the request context is gone and no client is pinned", () => {
		const scoped = requestScopedDatabase();
		expect(() => scoped.orm).toThrow("Nitro request context is not available");
	});

	it("reads the pinned client without the request context", () => {
		const scoped = requestScopedDatabase();
		expect(withPinnedDatabase(pinned, () => scoped.orm)).toBe("pinned");
	});

	it("keeps the pinned client across awaits of the work it wraps", async () => {
		const scoped = requestScopedDatabase();
		const value = await withPinnedDatabase(pinned, async () => {
			await new Promise<void>((resolve) => {
				setTimeout(resolve, 5);
			});
			return scoped.orm;
		});
		expect(value).toBe("pinned");
	});

	it("runs the work as it is when the request has no client", () => {
		expect(withPinnedDatabase(undefined, () => "ran")).toBe("ran");
	});
});

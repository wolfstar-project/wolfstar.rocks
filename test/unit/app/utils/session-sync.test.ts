import { describe, expect, it, vi } from "vitest";
import { syncSession } from "~/utils/session-sync";

function deps(overrides: Partial<Parameters<typeof syncSession>[0]> = {}) {
	return {
		signedIn: true,
		refresh: vi.fn(async () => {}),
		fetchSession: vi.fn(async () => {}),
		warn: vi.fn(),
		...overrides,
	};
}

describe("syncSession", () => {
	it("renews the tokens and then reads the session for a signed-in browser", async () => {
		const order: Array<string> = [];
		await syncSession(
			deps({
				refresh: vi.fn(async () => void order.push("refresh")),
				fetchSession: vi.fn(async () => void order.push("session")),
			}),
		);
		expect(order).toEqual(["refresh", "session"]);
	});

	it("only reads the session for a browser nobody signed in on", async () => {
		const input = deps({ signedIn: false });
		await syncSession(input);
		expect(input.refresh).not.toHaveBeenCalled();
		expect(input.fetchSession).toHaveBeenCalledOnce();
	});

	it("still reads the session when the renewal fails", async () => {
		const input = deps({ refresh: vi.fn(() => Promise.reject(new Error("409"))) });
		await syncSession(input);
		expect(input.fetchSession).toHaveBeenCalledOnce();
	});

	// WOLFSTAR-ROCKS-81: Cloudflare refuses the session read of a crawler, and the
	// rejection escaped as an unhandled one.
	it("resolves and warns when the session read fails", async () => {
		const failure = new Error("Automated traffic is not allowed on this resource.");
		const input = deps({ fetchSession: vi.fn(() => Promise.reject(failure)) });
		await expect(syncSession(input)).resolves.toBeUndefined();
		expect(input.warn).toHaveBeenCalledWith(expect.any(String), failure);
	});
});

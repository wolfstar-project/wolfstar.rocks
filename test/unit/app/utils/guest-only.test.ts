import { describe, expect, it, vi } from "vitest";
import { guestOnlyRedirect } from "~/utils/guest-only";

describe("guestOnlyRedirect", () => {
	it("sends a signed-in visitor to the dashboard", async () => {
		const target = await guestOnlyRedirect({
			fetchSession: vi.fn(async () => {}),
			isSignedIn: () => true,
			warn: vi.fn(),
		});
		expect(target).toBe("/app");
	});

	it("lets a signed-out visitor through", async () => {
		const target = await guestOnlyRedirect({
			fetchSession: vi.fn(async () => {}),
			isSignedIn: () => false,
			warn: vi.fn(),
		});
		expect(target).toBeNull();
	});

	// Cloudflare refuses the session read of automated browsers, and the refusal
	// thrown out of the route middleware replaced the login page with a blank one.
	it("lets the visitor through when the session cannot be read", async () => {
		const warn = vi.fn();
		const target = await guestOnlyRedirect({
			fetchSession: vi.fn(() =>
				Promise.reject(new Error("Automated traffic is not allowed on this resource.")),
			),
			isSignedIn: () => false,
			warn,
		});
		expect(target).toBeNull();
		expect(warn).toHaveBeenCalledOnce();
	});
});

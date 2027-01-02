import type { VerificationRequestState } from "#shared/utils/verification";
import { describe, expect, it, vi } from "vitest";
import {
	VERIFICATION_POLL_DELAYS,
	readVerificationRouteCode,
	settleVerificationRequest,
} from "~/utils/verification-requests";

function state(overrides: Partial<VerificationRequestState> = {}): VerificationRequestState {
	return { error: null, id: "1", kind: "Verify", processed: false, ...overrides };
}

const noWait = () => Promise.resolve();

describe("settleVerificationRequest", () => {
	it("asks until the bot has done the request", async () => {
		const read = vi
			.fn<() => Promise<VerificationRequestState>>()
			.mockResolvedValueOnce(state())
			.mockResolvedValueOnce(state({ processed: true }));

		await expect(settleVerificationRequest(read, { wait: noWait })).resolves.toStrictEqual({
			state: "done",
		});
		expect(read).toHaveBeenCalledTimes(2);
	});

	it("hands on the bot's reason when it could not", async () => {
		const error = { code: "MissingPermissions", detail: "Manage Roles" } as const;
		const read = vi.fn(() => Promise.resolve(state({ error, processed: true })));

		await expect(settleVerificationRequest(read, { wait: noWait })).resolves.toStrictEqual({
			error,
			state: "failed",
		});
	});

	it("backs off between the looks and gives up after them", async () => {
		const waits: number[] = [];
		const read = vi.fn(() => Promise.resolve(state()));

		const outcome = await settleVerificationRequest(read, {
			wait: (milliseconds) => {
				waits.push(milliseconds);
				return Promise.resolve();
			},
		});

		expect(outcome).toStrictEqual({ state: "timeout" });
		expect(waits).toStrictEqual([...VERIFICATION_POLL_DELAYS]);
		expect(waits.at(-1)).toBeGreaterThan(waits[0]!);
	});

	it("tries a failed look again once, then says it cannot read the request", async () => {
		const flaky = vi
			.fn<() => Promise<VerificationRequestState>>()
			.mockRejectedValueOnce(new Error("offline"))
			.mockResolvedValueOnce(state({ processed: true }));
		await expect(settleVerificationRequest(flaky, { wait: noWait })).resolves.toStrictEqual({
			state: "done",
		});

		const down = vi.fn(() => Promise.reject(new Error("offline")));
		await expect(settleVerificationRequest(down, { wait: noWait })).resolves.toStrictEqual({
			state: "unreachable",
		});
		expect(down).toHaveBeenCalledTimes(2);
	});
});

describe("readVerificationRouteCode", () => {
	it("reads the code a route put in its error", () => {
		expect(readVerificationRouteCode({ data: { data: { code: "limit" } } })).toBe("limit");
		expect(readVerificationRouteCode(new Error("boom"))).toBeNull();
		expect(readVerificationRouteCode(null)).toBeNull();
	});
});

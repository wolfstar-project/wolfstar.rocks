import type { SentryHookClient } from "~/utils/feedback-delivery";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendFeedback } from "~/utils/feedback-delivery";

type Hook = Parameters<SentryHookClient["on"]>[1];

function fakeClient() {
	let hook: Hook | undefined;
	const off = vi.fn();
	const client: SentryHookClient = {
		on: (_name, callback) => {
			hook = callback;
			return off;
		},
	};
	return { client, off, answer: (...args: Parameters<Hook>) => hook?.(...args) };
}

describe("sendFeedback", () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it("is delivered when the ingest answers 200 to this feedback", async () => {
		const { client, answer, off } = fakeClient();
		const result = sendFeedback(client, () => "abc");
		answer({ event_id: "other" }, { statusCode: 500 });
		answer({ event_id: "abc" }, { statusCode: 200 });
		expect(await result).toEqual({ _tag: "Delivered" });
		expect(off).toHaveBeenCalledOnce();
	});

	it("is rejected, with the status, when the ingest refuses it (403 for a domain it does not allow)", async () => {
		const { client, answer } = fakeClient();
		const result = sendFeedback(client, () => "abc");
		answer({ event_id: "abc" }, { statusCode: 403 });
		expect(await result).toEqual({ _tag: "Rejected", status: 403 });
	});

	it("is unconfirmed when nothing answers in time", async () => {
		const { client, off } = fakeClient();
		const result = sendFeedback(client, () => "abc", 5000);
		await vi.advanceTimersByTimeAsync(5000);
		expect(await result).toEqual({ _tag: "Unconfirmed" });
		expect(off).toHaveBeenCalledOnce();
	});

	it("is unconfirmed when the SDK dropped the event and gave no id", async () => {
		const { client, answer } = fakeClient();
		const result = sendFeedback(client, () => undefined, 1000);
		answer({ event_id: undefined }, { statusCode: 200 });
		await vi.advanceTimersByTimeAsync(1000);
		expect(await result).toEqual({ _tag: "Unconfirmed" });
	});
});

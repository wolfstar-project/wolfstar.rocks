/** How long to wait for Sentry's answer before the feedback counts as not confirmed. */
export const FEEDBACK_DELIVERY_TIMEOUT_MS = 10_000;

/** What happened to a feedback once it left the browser. */
export type FeedbackDelivery =
	| { _tag: "Delivered" }
	/** Sentry's ingest answered with a status that is not 2xx (403 for a domain it does not allow). */
	| { _tag: "Rejected"; status: number }
	/** No answer in time: the request failed, an ad blocker dropped it, or the visitor is offline. */
	| { _tag: "Unconfirmed" };

/** The part of a Sentry client this needs: its `afterSendEvent` hook. */
export interface SentryHookClient {
	on: (
		hook: "afterSendEvent",
		callback: (event: { event_id?: string }, response: { statusCode?: number } | void) => void,
	) => () => void;
}

/**
 * Sends a feedback and waits for Sentry's answer to it. `captureFeedback` gives
 * no result: the ingest can refuse the event after the form said it was sent.
 * The hook is set before `capture` runs; Sentry sends asynchronously, so the
 * event id is known by the time the answer comes.
 */
export function sendFeedback(
	client: SentryHookClient,
	capture: () => string | undefined,
	timeoutMs: number = FEEDBACK_DELIVERY_TIMEOUT_MS,
): Promise<FeedbackDelivery> {
	return new Promise((resolve) => {
		let eventId: string | undefined;
		const finish = (delivery: FeedbackDelivery) => {
			clearTimeout(timer);
			off();
			resolve(delivery);
		};
		const timer = setTimeout(finish, timeoutMs, { _tag: "Unconfirmed" });
		const off = client.on("afterSendEvent", (event, response) => {
			if (eventId === undefined || event.event_id !== eventId) {
				return;
			}
			const status = response ? response.statusCode : undefined;
			if (status === undefined) {
				finish({ _tag: "Unconfirmed" });
			} else if (status >= 200 && status < 300) {
				finish({ _tag: "Delivered" });
			} else {
				finish({ _tag: "Rejected", status });
			}
		});
		eventId = capture();
	});
}

import * as Sentry from "@sentry/nuxt";
import { isMarketingPath } from "~/utils/marketing-routes";

/**
 * What a replay hides: everything. All text and all inputs are masked and all
 * media is blocked, so a surface that shows a name, username, avatar, ID or
 * moderation reason is hidden without anyone having to mark it, and a new
 * surface cannot leak until somebody remembers to. A recording still shows the
 * layout, the clicks, the scrolling and the navigation.
 *
 * There is no unmask list: nothing is known safe to record as text. The
 * `data-sentry-mask` selectors stay so a marked surface remains hidden if the
 * defaults above are ever relaxed.
 */
const REPLAY_PRIVACY = {
	blockAllMedia: true,
	maskAllInputs: true,
	maskAllText: true,
	mask: ["[data-sentry-mask]"],
	block: ["[data-sentry-mask] img"],
};

/** Whether the visitor currently allows session replay; a pending load checks it again. */
let allowed = false;
/** Whether a withdrawal stopped the replay, as opposed to a session the sample left out. */
let stopped = false;
let pending: Promise<void> | undefined;

/**
 * Starts Sentry Session Replay once the visitor allowed it. Loaded from the
 * Sentry CDN (allowed by CSP) so its rrweb bundle stays out of the app bundle,
 * and never on marketing pages, where it would compete with first paint. Does
 * nothing while Sentry is not set up (no DSN).
 *
 * A replay stopped earlier in the visit, by a withdrawal, starts again. Its
 * `start()` skips the session sample rate, so a visitor who turns replay back
 * on is recorded for the rest of that visit. A session the sample left out
 * stays out: the function runs on every route change.
 */
export function startSessionReplay(pathname: string): void {
	allowed = true;
	if (!Sentry.getClient() || isMarketingPath(pathname)) return;

	const replay = Sentry.getReplay();
	if (replay) {
		if (stopped) {
			stopped = false;
			replay.start();
		}
		return;
	}

	pending ??= Sentry.lazyLoadIntegration("replayIntegration")
		// oxlint-disable-next-line promise/always-return -- the chain only performs the side effect
		.then((replayIntegration) => {
			// The visitor may have withdrawn consent while the bundle loaded.
			if (allowed) Sentry.addIntegration(replayIntegration(REPLAY_PRIVACY));
		})
		.catch(() => {
			// A blocked CDN request leaves the page without a replay; a later choice retries.
		})
		.finally(() => {
			pending = undefined;
		});
}

/**
 * Stops the replay of this page when the visitor withdraws consent, and keeps
 * a load still in flight from adding it.
 */
export function stopSessionReplay(): void {
	allowed = false;
	const replay = Sentry.getReplay();
	if (!replay || stopped) return;
	stopped = true;
	void replay.stop();
}

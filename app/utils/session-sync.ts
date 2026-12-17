interface SessionSyncDeps {
	/** Whether this browser remembers someone signed in (`hasAuthHint()`). */
	signedIn: boolean;
	/** Renews the Discord tokens (`/api/auth/refresh`). */
	refresh: () => Promise<void>;
	/** Reads who is signed in. */
	fetchSession: () => Promise<void>;
	warn: (message: string, error: unknown) => void;
}

/**
 * Renews the tokens of a signed-in browser, then reads the session.
 *
 * Both run in the background, on mount and when the tab comes back. A failure
 * leaves the session as it was, and the next run tries again, so it is logged
 * and not thrown: thrown, it escapes as an unhandled rejection. Cloudflare
 * refuses the session read of every crawler, which made each crawl an issue.
 */
export async function syncSession(deps: SessionSyncDeps): Promise<void> {
	// The session read below answers whatever the renewal did, so its failure
	// needs no handling of its own.
	if (deps.signedIn) {
		await deps.refresh().catch(() => {});
	}
	await deps.fetchSession().catch((error: unknown) => {
		deps.warn("[session] Could not read the session; keeping the current one.", error);
	});
}

interface GuestOnlyDeps {
	/** Reads who is signed in (`useUserSession().fetchSession`). */
	fetchSession: () => Promise<void>;
	/** Whether the session read found someone signed in. */
	isSignedIn: () => boolean;
	warn: (message: string, error: unknown) => void;
}

/**
 * Decides where a guest-only page sends its visitor: the dashboard for someone
 * signed in, nowhere (`null`) for everyone else.
 *
 * A failed session read counts as signed out. The login page only hands the
 * visitor to Discord, which works whether they were signed in or not, so the
 * failure is logged and not thrown: thrown out of a route middleware during
 * hydration, it swaps the page for the error page.
 */
export async function guestOnlyRedirect(deps: GuestOnlyDeps): Promise<"/app" | null> {
	await deps.fetchSession().catch((error: unknown) => {
		deps.warn("[auth] Could not read the session; treating the visitor as signed out.", error);
	});
	return deps.isSignedIn() ? "/app" : null;
}

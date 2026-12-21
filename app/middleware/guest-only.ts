// Sends a signed-in visitor away from the login page. It replaces the
// `auth: { only: "guest" }` rule of @nuxtjs/better-auth, whose middleware
// throws when the session cannot be read (Cloudflare refuses that read to
// automated browsers) and so blanked the page.
export default defineNuxtRouteMiddleware(async () => {
	const { fetchSession, loggedIn } = useUserSession();
	const target = await guestOnlyRedirect({
		fetchSession: () => fetchSession(),
		isSignedIn: () => loggedIn.value,
		// oxlint-disable-next-line no-console -- an expected refusal for crawlers, kept out of Sentry on purpose
		warn: (message, error) => console.warn(message, error),
	});
	if (target) {
		return navigateTo(target);
	}
});

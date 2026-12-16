export function useSessionRefresh() {
	const { fetchSession } = useUserSession();
	const documentVisibility = useDocumentVisibility();

	function refreshAndSync(): Promise<void> {
		// Only someone this browser remembers as signed in has Discord tokens to
		// renew; for every other visitor the refresh is a server round trip that
		// can only answer "nobody", so they go straight to asking who they are.
		return syncSession({
			signedIn: hasAuthHint(),
			refresh: async () => {
				await $fetch("/api/auth/refresh");
			},
			fetchSession: () => fetchSession(),
			// oxlint-disable-next-line no-console -- a failed background read, kept out of Sentry on purpose
			warn: (message, error) => console.warn(message, error),
		});
	}

	onMounted(() => {
		if (import.meta.test) return;
		void refreshAndSync();
	});

	if (import.meta.client) {
		watch(documentVisibility, (visibility) => {
			if (visibility !== "visible" || import.meta.test) return;
			void refreshAndSync();
		});
	}
}

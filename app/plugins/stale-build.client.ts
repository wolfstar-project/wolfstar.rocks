import {
	STALE_BUILD_ASKING_STATE,
	STALE_RELOAD_STORAGE_KEY,
	hasUnsavedEdits,
	hasOpenEditor,
	isWithinReloadCooldown,
	type StaleBuildReason,
} from "#shared/utils/stale-build";

/**
 * Gets a tab out of an older build instead of leaving it on a page that fails.
 *
 * A tab left open across a deployment keeps running the build it loaded. Once
 * the server moves on, three things go wrong at once: every `/api/**` call is
 * refused with the 409 for outdated clients, the next section the person opens
 * asks for a script chunk that is no longer there (the dashboard loads each
 * section with `defineAsyncComponent`, which Nuxt's own chunk-reload only
 * covers for router navigations), and the page shows skeletons and errors where
 * the content was. The update prompt is only a lazy chunk of that same build, so
 * it can be as unreachable as the sections.
 *
 * `recover()` is what the triggers call (`plugins/skew-protection.client.ts` for
 * the 409 and for coming back to the tab, `app:chunkError` below, and the
 * dashboard's section loader):
 * - nothing unsaved: reload at once, after waking the new service worker so the
 *   reload is not served the old build from its precache;
 * - unsaved edits: leave the page alone and, when the page is already failing,
 *   ask with a toast (a reload keeps the staged edits through `persistState`);
 * - a reload less than a minute ago did not help: ask instead of looping.
 */
/** Asks again at most this often: the requests of one burst fail together. */
const ASK_THROTTLE_MS = 5000;

export default defineNuxtPlugin({
	name: "wolfstar:stale-build",
	setup(nuxtApp) {
		const stagedChanges = useState<Record<string, object | undefined>>(
			"guild:settings:changes",
			() => ({}),
		);
		const dirtyPolicyCards = useState<string[]>("app:antinuke:dirty-policy-cards", () => []);
		// True while the toast below is on screen; `skew/Prompt.client.vue` stays closed
		// meanwhile, so the person is never shown the same notice twice.
		const asking = useState<boolean>(STALE_BUILD_ASKING_STATE, () => false);

		let recovering = false;
		let lastAskedAt = 0;

		function waitForState(worker: ServiceWorker, done: readonly ServiceWorkerState[]) {
			return new Promise<void>((resolve) => {
				const finish = () => {
					worker.removeEventListener("statechange", onChange);
					resolve();
				};
				const onChange = () => {
					if (done.includes(worker.state)) finish();
				};
				worker.addEventListener("statechange", onChange);
				// A worker that never settles must not hold the reload back.
				setTimeout(finish, 4000);
				onChange();
			});
		}

		/**
		 * A new deployment ships a new service worker that installs and then waits
		 * (`registerType: "prompt"`), while the old one keeps serving the old build
		 * from its precache. Wake it, or the reload lands on the same old build.
		 */
		async function activateWaitingWorker() {
			if (!("serviceWorker" in navigator)) return;
			try {
				const registration = await navigator.serviceWorker.getRegistration();
				if (!registration) return;
				await registration.update();
				if (registration.installing) {
					await waitForState(registration.installing, [
						"installed",
						"activated",
						"redundant",
					]);
				}
				const waiting = registration.waiting;
				if (!waiting) return;
				await new Promise<void>((resolve) => {
					navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), {
						once: true,
					});
					// A service worker takes no target origin, unlike `window.postMessage`.
					// oxlint-disable-next-line unicorn/require-post-message-target-origin
					waiting.postMessage({ type: "SKIP_WAITING" });
					setTimeout(resolve, 3000);
				});
			} catch {
				// No worker, no network or storage blocked: the plain reload still works.
			}
		}

		function readReloadedAt() {
			try {
				return sessionStorage.getItem(STALE_RELOAD_STORAGE_KEY);
			} catch {
				return null;
			}
		}

		function rememberReload() {
			try {
				sessionStorage.setItem(STALE_RELOAD_STORAGE_KEY, String(Date.now()));
			} catch {
				// Without storage the cooldown cannot be kept; the reload still happens once.
			}
		}

		/** The person's own choice: the staged edits ride through the reload. */
		async function reloadKeepingEdits() {
			await activateWaitingWorker();
			rememberReload();
			// `persistState` carries `useState` through the reload: a flag left true would
			// hold the update prompt back on the new page, where no toast is up.
			asking.value = false;
			reloadNuxtApp({ force: true, persistState: true });
		}

		function askToReload() {
			// The toast can be dismissed, so a later failure asks again; the throttle only
			// stops the burst of requests that fail together from stacking asks.
			if (Date.now() - lastAskedAt < ASK_THROTTLE_MS) return;
			lastAskedAt = Date.now();
			asking.value = true;
			nuxtApp.runWithContext(() => {
				const { ts } = useI18n();
				useToast().add({
					"id": "stale-build",
					"color": "info",
					// The look of the update prompt (`skew/Prompt.client.vue`), whose chunk
					// may be the one that is gone: sparkle, text, Reload and close in a row.
					"icon": "ic:round-auto-awesome",
					"orientation": "horizontal",
					"title": ts("pwa.update_available"),
					"duration": 0,
					"onUpdate:open": (open: boolean) => {
						if (!open) asking.value = false;
					},
					"ui": {
						root: "items-center gap-3 rounded-[8px] not-has-[[data-slot=description]]:rounded-[8px] border border-info/30 bg-[color-mix(in_oklab,var(--color-info)_10%,var(--color-base-100))] px-3.5 py-3 ring-0",
						title: "font-medium text-[var(--ui-text-toned)]",
					},
					"actions": [
						{
							label: ts("pwa.reload"),
							color: "primary",
							onClick: () => void reloadKeepingEdits(),
						},
					],
				});
			});
		}

		async function recover(reason: StaleBuildReason): Promise<void> {
			// Offline, a reload would swap the page for the browser's own error page.
			if (recovering || !navigator.onLine) return;
			// Coming back to a tab that still works is no reason to interrupt it: the
			// update prompt covers that. Only a page that already fails asks.
			const quiet = reason === "return";

			if (
				hasUnsavedEdits(stagedChanges.value, dirtyPolicyCards.value) ||
				// Editors that keep a draft of their own until their Save are not in the
				// state above: an open dialog or a field being typed in counts as work.
				hasOpenEditor(document) ||
				isWithinReloadCooldown(readReloadedAt(), Date.now())
			) {
				if (!quiet) askToReload();
				return;
			}

			recovering = true;
			await activateWaitingWorker();
			rememberReload();
			window.location.reload();
		}

		nuxtApp.hook("app:chunkError", () => {
			void recover("chunk");
		});

		return { provide: { staleBuild: { recover } } };
	},
});

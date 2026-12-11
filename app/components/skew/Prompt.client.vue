<template>
	<div v-if="visible" style="view-transition-name: skew-update-prompt">
		<div class="update-notice" role="status">
			<UIcon
				name="ic:round-auto-awesome"
				class="size-5 shrink-0 text-info"
				aria-hidden="true"
			/>
			<p class="grow font-medium">{{ ts("pwa.update_available") }}</p>
			<UButton color="primary" size="sm" :label="ts('pwa.reload')" @click="reload" />
			<UButton
				color="neutral"
				variant="ghost"
				size="sm"
				icon="ic:round-close"
				:aria-label="ts('pwa.dismiss')"
				@click="dismiss"
			/>
		</div>
	</div>
</template>

<script setup lang="ts">
import { STALE_BUILD_ASKING_STATE } from "#shared/utils/stale-build";

const { ts } = useI18n();

interface DocumentWithActiveVT extends Document {
	readonly activeViewTransition: ViewTransition | null;
}

const skewProtection = useSkewProtection();
const isOnline = skewProtection.isOnline;
const isAppOutdated = skewProtection.isAppOutdated;
const serverVersion = skewProtection.serverVersion;
const manifest = skewProtection.manifest;
const nuxtApp = useNuxtApp();
const { $pwa } = nuxtApp;

const chunksOutdated = ref(false);
// Identifies the deployment currently being advertised. The SSE/WS strategies
// fill `serverVersion` from `skew:message`, but under `updateStrategy: "polling"`
// it stays undefined, so fall back to the manifest build id, which changes on
// every deployment (and is always set when `isAppOutdated` is true). Tracking
// the dismissed id rather than a sticky boolean lets a later deployment re-open
// the prompt instead of being silenced for the rest of the tab's lifetime.
const currentVersion = computed(() => serverVersion.value ?? manifest.value?.id);
const dismissedVersion = ref<string | undefined>(undefined);

skewProtection.onCurrentChunksOutdated(() => {
	chunksOutdated.value = true;
});

// `manifest` is populated by the `app:manifest:update` hook that
// `plugins/skew-protection.client.ts` registers at boot, so this component sees
// an update that landed before it was mounted -- it is lazy behind DeferredMount.
// Prerendered routes are deliberately not excluded: their HTML ships with the
// deployment, so a build id older than `builds/latest.json` there means the
// browser really is holding a stale copy and a reload does resolve it.
// The stale-build toast (`plugins/stale-build.client.ts`) asks the same thing when a page
// already fails; while it is up, this prompt would be a second copy of it.
const toastAsking = useState<boolean>(STALE_BUILD_ASKING_STATE, () => false);

const isOpen = computed(() => {
	if (!isOnline.value || toastAsking.value) return false;
	if (chunksOutdated.value) return true;
	return isAppOutdated.value && currentVersion.value !== dismissedVersion.value;
});

function dismiss() {
	chunksOutdated.value = false;
	dismissedVersion.value = currentVersion.value;
}

// @vite-pwa/nuxt v2 no longer exposes the registration on `$pwa`; the page's own
// registration (the worker is registered at "/") is the one that matters here.
function getSWRegistration() {
	if (!$pwa || !("serviceWorker" in navigator)) return Promise.resolve(undefined);
	// Rejects when the browser blocks service-worker storage: treat it as "no worker".
	return navigator.serviceWorker.getRegistration().catch(() => undefined);
}

async function reload() {
	// A new deployment ships a new service worker that installs but waits
	// (registerType: "prompt"). Activate it so the reload is served the freshly
	// precached assets instead of the previous version held by the old worker;
	// updateServiceWorker(true) skips waiting and reloads once the new worker
	// takes control. Fall back to a plain reload when no worker update is pending.
	const registration = await getSWRegistration();
	if (registration?.waiting) {
		try {
			await $pwa?.updateServiceWorker(true);
			return;
		} catch {
			// The worker could not be activated: a plain reload still gets the user out.
		}
	}
	reloadNuxtApp({ force: true, persistState: true });
}

const { effectiveReduceMotion } = useReduceMotion();
const visible = ref(isOpen.value);

if (import.meta.client) {
	watch(isOpen, (newVal) => {
		// When the prompt opens for a new deployment, proactively check for the
		// matching service-worker update so it is waiting (and can be activated)
		// by the time the user chooses to reload.
		if (newVal)
			void getSWRegistration()
				.then((registration) => registration?.update())
				.catch(() => undefined);
		if (!document.startViewTransition || effectiveReduceMotion.value) {
			visible.value = newVal;
			return;
		}
		if ((document as DocumentWithActiveVT).activeViewTransition) {
			visible.value = newVal;
			return;
		}
		document.startViewTransition(async () => {
			visible.value = newVal;
			await nextTick();
		});
	});
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

/* Same recipe as the dashboard's notices (ServersNotice): 8px corners, a tint of the
   status colour and a border of it. It floats over the page, so the tint sits on a
   solid surface instead of on transparency. */
.update-notice {
	@apply flex items-center gap-3 rounded-[8px] px-3.5 py-3 text-sm leading-normal shadow-lg;
	background-color: color-mix(in oklab, var(--color-info) 10%, var(--color-base-100));
	border: 1px solid color-mix(in oklab, var(--color-info) 30%, transparent);
	color: var(--ui-text-toned);
}
</style>

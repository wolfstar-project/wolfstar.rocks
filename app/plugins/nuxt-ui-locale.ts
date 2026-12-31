import { getEnglishNuxtUiLocale, loadNuxtUiLocale } from "~/utils/nuxt-ui-locales";

/**
 * Provides `$nuxtUiLocale`, the pack `app.vue` hands to `UApp`. The first one is
 * awaited, on the server and before hydration, so both render the same strings;
 * for English nothing is fetched. A language switch keeps the pack on screen
 * until the next one has arrived.
 */
export default defineNuxtPlugin({
	name: "wolfstar:nuxt-ui-locale",
	enforce: "post",
	env: { islands: false },
	async setup() {
		const { locale } = useAppLocale();

		// A pack that does not load costs the library's own strings, not the page.
		const loadOrEnglish = (code: string) =>
			loadNuxtUiLocale(code).catch((error: unknown) => {
				console.warn(
					`[nuxt-ui-locale] No Nuxt UI strings for ${code}, using English.`,
					error,
				);
				return getEnglishNuxtUiLocale(code);
			});

		const nuxtUiLocale = shallowRef(await loadOrEnglish(locale.value));

		if (import.meta.client) {
			watch(locale, async (code) => {
				const pack = await loadOrEnglish(code);
				// Another switch may have happened while this pack loaded.
				if (locale.value === code) {
					nuxtUiLocale.value = pack;
				}
			});
		}

		return { provide: { nuxtUiLocale } };
	},
});

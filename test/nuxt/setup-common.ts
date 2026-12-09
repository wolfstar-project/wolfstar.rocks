import { beforeEach } from "vitest";
import { currentLocales } from "../../config/i18n";
import { type LocaleMessages, mergeLocaleMessages } from "../../config/i18n-empty-placeholders";

/**
 * Twemoji images come from jsDelivr, and a picker lists thousands of them: left
 * to the network, every picker test waits on a CDN. The tests keep the address on
 * `data-src` and load a pixel instead.
 */
const TWEMOJI_ORIGIN = "https://cdn.jsdelivr.net/gh/jdecked/twemoji";
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
const imageSource = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
if (imageSource?.set) {
	const { get: getSource, set: setSource } = imageSource;
	Object.defineProperty(HTMLImageElement.prototype, "src", {
		...imageSource,
		get(this: HTMLImageElement) {
			return getSource?.call(this) as string;
		},
		set(this: HTMLImageElement, value: string) {
			if (!String(value).startsWith(TWEMOJI_ORIGIN)) {
				setSource.call(this, value);
				return;
			}
			this.dataset.src = value;
			setSource.call(this, PIXEL);
		},
	});
}

/**
 * Nuxt I18n Micro does not bundle messages: the client fetches them from
 * `/{apiBaseUrl}/{page}/{locale}/data.json`, a route Nitro owns, which a test
 * has no server for. Without these messages, every mounted component renders
 * raw translation keys instead of copy.
 *
 * The bundles served here are the ones the app ships, merged over `en-US` the
 * way the module's build-time fallback merge does, so tests assert real copy and
 * real fallback behaviour. They load lazily: only a locale a test actually asks
 * for is ever fetched.
 */
const DEFAULT_LOCALE = "en-US";
/** `disablePageLocales` collapses every route onto the single global bundle. */
export const PAGE = "index";

const bundles = import.meta.glob<LocaleMessages>("../../i18n/.locales-build/*.json", {
	import: "default",
});

function loadBundle(code: string): Promise<LocaleMessages> {
	return bundles[`../../i18n/.locales-build/${code}.json`]?.() ?? Promise.resolve({});
}

export async function resolveMessages(code: string): Promise<LocaleMessages> {
	const messages = await loadBundle(code);
	if (code === DEFAULT_LOCALE) return messages;
	return mergeLocaleMessages(await loadBundle(DEFAULT_LOCALE), messages);
}

export const localeCodes = new Set(currentLocales.map(({ code }) => code));

// The loaded dictionary lives on the per-test Nuxt app, so it is seeded again
// for every test. Seeding it directly is what makes the *first* render
// translated: the plugin's own initial load already ran while the entry booted
// the app, before any setup file ran.
beforeEach(async () => {
	useNuxtApp().$mergeTranslations(await resolveMessages(DEFAULT_LOCALE));
});

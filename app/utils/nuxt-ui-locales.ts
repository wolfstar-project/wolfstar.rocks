import { en } from "@nuxt/ui/locale";
import { currentLocales } from "~~/config/i18n";

export type NuxtUiLocale = typeof en;

/**
 * App locale code → Nuxt UI locale pack. Each pack is a chunk of its own: they
 * were all in the entry, so every visitor downloaded 22 languages to read one.
 */
const packLoaders: Record<string, () => Promise<{ default: NuxtUiLocale }>> = {
	"cs-CZ": () => import("@nuxt/ui/runtime/locale/cs.js"),
	"da-DK": () => import("@nuxt/ui/runtime/locale/da.js"),
	"de-DE": () => import("@nuxt/ui/runtime/locale/de.js"),
	"el-GR": () => import("@nuxt/ui/runtime/locale/el.js"),
	"en-GB": () => import("@nuxt/ui/runtime/locale/en_gb.js"),
	"es-419": () => import("@nuxt/ui/runtime/locale/es.js"),
	"es-ES": () => import("@nuxt/ui/runtime/locale/es.js"),
	"fi-FI": () => import("@nuxt/ui/runtime/locale/fi.js"),
	"fr-FR": () => import("@nuxt/ui/runtime/locale/fr.js"),
	"hi-IN": () => import("@nuxt/ui/runtime/locale/hi.js"),
	"hr-HR": () => import("@nuxt/ui/runtime/locale/hr.js"),
	"hu-HU": () => import("@nuxt/ui/runtime/locale/hu.js"),
	"id-ID": () => import("@nuxt/ui/runtime/locale/id.js"),
	"it-IT": () => import("@nuxt/ui/runtime/locale/it.js"),
	"ko-KR": () => import("@nuxt/ui/runtime/locale/ko.js"),
	"lt-LT": () => import("@nuxt/ui/runtime/locale/lt.js"),
	"nl-NL": () => import("@nuxt/ui/runtime/locale/nl.js"),
	"pt-PT": () => import("@nuxt/ui/runtime/locale/pt.js"),
	"ro-RO": () => import("@nuxt/ui/runtime/locale/ro.js"),
	"ru-RU": () => import("@nuxt/ui/runtime/locale/ru.js"),
	"tr-TR": () => import("@nuxt/ui/runtime/locale/tr.js"),
	"uk-UA": () => import("@nuxt/ui/runtime/locale/uk.js"),
};

/** The English pack under an app locale's code and name. */
export function getEnglishNuxtUiLocale(code: string): NuxtUiLocale {
	const appLocale = currentLocales.find((entry) => entry.code === code);
	return { ...en, code, name: appLocale?.displayName ?? code };
}

/**
 * The Nuxt UI locale pack for an app locale, for `UApp`, so the library's own
 * strings (menus, search fields, close buttons) follow the language on screen.
 * It is the English pack when Nuxt UI ships none for the locale.
 */
export async function loadNuxtUiLocale(code: string): Promise<NuxtUiLocale> {
	const load = packLoaders[code];
	if (!load) return getEnglishNuxtUiLocale(code);
	const { default: pack } = await load();
	return { ...pack, code };
}

import { currentLocales } from "~~/config/i18n";

export type AppLocaleCode = (typeof currentLocales)[number]["code"];

const APP_LOCALE_CODES = new Set<string>(currentLocales.map((locale) => locale.code));

/** Narrows a string to a locale code the app ships, so route and cookie input stays checked. */
export function isAppLocaleCode(value: string): value is AppLocaleCode {
	return APP_LOCALE_CODES.has(value);
}

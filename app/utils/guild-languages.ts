import { localeFlagSrc } from "~/utils/locale-flags";

/**
 * The name of a language, written in `locale`, from the runtime's data. Null
 * when the runtime does not know the tag.
 */
function languageName(locale: string, langKey: string): string | null {
	try {
		const name = new Intl.DisplayNames([locale], { type: "language" }).of(langKey);
		if (name === undefined || name === "" || name === langKey) {
			return null;
		}
		return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
	} catch {
		// A tag the runtime cannot read throws a RangeError: it is shown as the tag.
		return null;
	}
}

/**
 * The names of a language the bot speaks: the one its speakers use, then the
 * English one when it differs. The tag alone when the runtime does not know
 * it. The names come from the runtime, so every tag the bot sends has one.
 */
export function mapLanguageKeysToNames(langKey: string): [string] | [string, string] {
	const english = languageName("en", langKey);
	const native = languageName(langKey, langKey) ?? english;
	if (native === null) {
		return [langKey];
	}
	return english === null || english === native ? [native] : [native, english];
}

/**
 * What a language select shows for each tag the bot offers. The bot offers
 * only the languages it translates enough, so the server's own language is
 * added when it is not one of them, and the select still shows it as picked.
 *
 * @param current The language the server has.
 */
export function guildLanguageOptions(languages: readonly string[], current?: string | null) {
	const tags = current && !languages.includes(current) ? [current, ...languages] : languages;
	return tags.map((langKey) => {
		const [nativeName, englishName] = mapLanguageKeysToNames(langKey);

		return {
			flag: localeFlagSrc(langKey),
			label: englishName ?? nativeName,
			// The name speakers use, then the tag the bot stores.
			note: `${nativeName} · ${langKey}`,
			value: langKey,
		};
	});
}

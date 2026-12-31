import { en } from "@nuxt/ui/locale";
import { describe, expect, it } from "vitest";
import { getEnglishNuxtUiLocale, loadNuxtUiLocale } from "~/utils/nuxt-ui-locales";
import { currentLocales } from "~~/config/i18n";

describe("loadNuxtUiLocale", () => {
	it("has a pack under every configured app locale code", async () => {
		const packs = await Promise.all(currentLocales.map(({ code }) => loadNuxtUiLocale(code)));

		expect(packs.map((pack) => pack.code)).toEqual(currentLocales.map(({ code }) => code));
	});

	it("gives Italian its own strings", async () => {
		const italian = await loadNuxtUiLocale("it-IT");

		expect(italian.messages.selectMenu.search).not.toBe(en.messages.selectMenu.search);
	});

	it("gives a locale Nuxt UI has no pack for the English strings", async () => {
		const pack = await loadNuxtUiLocale("xx-XX");

		expect(pack.code).toBe("xx-XX");
		expect(pack.messages).toEqual(en.messages);
	});
});

describe("getEnglishNuxtUiLocale", () => {
	it("keeps the app's code over the English strings", () => {
		const pack = getEnglishNuxtUiLocale("it-IT");

		expect(pack.code).toBe("it-IT");
		expect(pack.messages).toEqual(en.messages);
	});
});

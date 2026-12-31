import type { ShallowRef } from "vue";
import type { NuxtUiLocale } from "~/utils/nuxt-ui-locales";
import { mockNuxtImport } from "@nuxt/test-utils/runtime";
import { beforeEach, describe, expect, it, vi } from "vitest";
import nuxtUiLocalePlugin from "~/plugins/nuxt-ui-locale";
import { getEnglishNuxtUiLocale } from "~/utils/nuxt-ui-locales";

const { active, loadPack } = vi.hoisted(() => ({
	active: { locale: undefined as { value: string } | undefined },
	loadPack: vi.fn<(code: string) => Promise<NuxtUiLocale>>(),
}));

vi.mock("~/utils/nuxt-ui-locales", async (importOriginal) => ({
	...(await importOriginal<object>()),
	loadNuxtUiLocale: loadPack,
}));

mockNuxtImport("useAppLocale", (original) => () => ({
	...original(),
	...(active.locale ? { locale: active.locale } : null),
}));

/** A pack that can be told from the English fallback, which has the same code. */
function packOf(code: string): NuxtUiLocale {
	return { ...getEnglishNuxtUiLocale(code), name: `pack:${code}` };
}

async function runPlugin(): Promise<ShallowRef<NuxtUiLocale>> {
	const nuxtApp = useNuxtApp();
	const result = await nuxtApp.runWithContext(() => nuxtUiLocalePlugin(nuxtApp));
	if (!result?.provide) {
		throw new Error("The plugin provided nothing");
	}
	return result.provide.nuxtUiLocale;
}

describe("nuxt-ui-locale plugin", () => {
	const locale = ref("en-US");

	beforeEach(() => {
		locale.value = "en-US";
		active.locale = locale;
		loadPack.mockReset().mockImplementation(async (code) => packOf(code));
	});

	it("has the active locale's pack before the app renders", async () => {
		locale.value = "it-IT";

		const provided = await runPlugin();

		expect(provided.value.name).toBe("pack:it-IT");
	});

	it("falls back to English strings when a pack does not load", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		loadPack.mockRejectedValue(new TypeError("Failed to fetch"));
		locale.value = "it-IT";

		const provided = await runPlugin();

		expect(provided.value).toEqual(getEnglishNuxtUiLocale("it-IT"));
		expect(warn).toHaveBeenCalled();
		warn.mockRestore();
	});

	it("keeps the latest language when an older pack arrives last", async () => {
		const provided = await runPlugin();
		const arrivals = new Map<string, () => void>();
		loadPack.mockImplementation(
			(code) =>
				new Promise((resolve) => {
					arrivals.set(code, () => resolve(packOf(code)));
				}),
		);

		locale.value = "it-IT";
		await nextTick();
		locale.value = "de-DE";
		await nextTick();
		expect(provided.value.name).toBe("pack:en-US");

		arrivals.get("de-DE")?.();
		await vi.waitFor(() => expect(provided.value.name).toBe("pack:de-DE"));
		arrivals.get("it-IT")?.();
		await new Promise((resolve) => {
			setTimeout(resolve, 0);
		});

		expect(provided.value.name).toBe("pack:de-DE");
	});
});

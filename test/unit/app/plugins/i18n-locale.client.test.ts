import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("i18n-locale.client plugin", () => {
	type PluginDefinition = {
		setup: (nuxtApp: { hook: (name: string, callback: () => Promise<void>) => void }) => void;
	};

	let setupPlugin: PluginDefinition["setup"];
	let currentLocale: string;
	let storedLocale: string | null;
	let mounted: (() => Promise<void>) | undefined;
	let switchLocale: ReturnType<typeof vi.fn>;

	beforeEach(async () => {
		vi.resetModules();
		currentLocale = "en-US";
		storedLocale = "it-IT";
		mounted = undefined;
		switchLocale = vi.fn(() => Promise.resolve(true));

		vi.stubGlobal("defineNuxtPlugin", (definition: PluginDefinition) => definition);
		vi.stubGlobal("useI18n", () => ({ getLocale: () => currentLocale, switchLocale }));
		vi.stubGlobal("usePreferredLocale", () => ({ preferredLocale: { value: storedLocale } }));
		vi.stubGlobal(
			"isAppLocaleCode",
			(locale: string) => locale === "en-US" || locale === "it-IT",
		);

		const plugin = (await import("~/plugins/i18n-locale.client"))
			.default as unknown as PluginDefinition;
		setupPlugin = plugin.setup;
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	function mountApp() {
		setupPlugin({
			hook: (name, callback) => {
				if (name === "app:mounted") mounted = callback;
			},
		});
	}

	it("applies a valid stored locale after the app mounts", async () => {
		mountApp();

		expect(switchLocale).not.toHaveBeenCalled();
		await mounted?.();
		expect(switchLocale).toHaveBeenCalledWith("it-IT");
	});

	it.each([
		{ current: "en-US", stored: null },
		{ current: "en-US", stored: "" },
		{ current: "en-US", stored: "fr-FR" },
		{ current: "it-IT", stored: "it-IT" },
	])("leaves the current locale unchanged for $stored", async ({ current, stored }) => {
		currentLocale = current;
		storedLocale = stored;
		mountApp();

		await mounted?.();
		expect(switchLocale).not.toHaveBeenCalled();
	});
});

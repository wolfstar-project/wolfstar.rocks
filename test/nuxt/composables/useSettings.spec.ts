import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, nextTick } from "vue";
import { DEFAULT_CUSTOM_THEME } from "~/utils/color-themes";

const mockColorMode = {
	preference: "system" as "system" | "light" | "dark",
	value: "light" as "light" | "dark",
};

mockNuxtImport("useColorMode", () => () => mockColorMode);

const STORAGE_KEY = "wolfstar-settings";

describe("useSettings", () => {
	beforeEach(() => {
		vi.resetModules();
		localStorage.clear();
		mockColorMode.preference = "system";
		mockColorMode.value = "light";
	});

	afterEach(async () => {
		// Flush the pending settings persistence before clearing so stored locale
		// preferences do not leak into the app boot of later test files.
		await nextTick();
		localStorage.clear();
	});

	function lastPersistedSettings(): unknown {
		const stored = localStorage.getItem(STORAGE_KEY);
		return stored === null ? undefined : JSON.parse(stored);
	}

	async function setupSettings() {
		const settingsModule = await import("~/composables/useSettings");
		settingsModule.resetSettingsStateForTests();
		let composable: ReturnType<typeof settingsModule.useSettings> | undefined;

		const TestComponent = defineComponent({
			setup() {
				composable = settingsModule.useSettings();
				return () => null;
			},
		});

		await mountSuspended(TestComponent);
		return composable!;
	}

	it("creates default settings", async () => {
		const { settings } = await setupSettings();

		expect(settings.value).toEqual({
			colorMode: "system",
			colorTheme: null,
			customTheme: DEFAULT_CUSTOM_THEME,
			darkShade: "ash",
			logDensity: "cozy",
			reduceMotion: false,
			selectedLocale: null,
			timeFormat: "auto",
		});
		await nextTick();
		expect(lastPersistedSettings()).toEqual(settings.value);
	});

	it("migrates legacy keys into wolfstar-settings", async () => {
		localStorage.setItem("user-prefers-reduced-motion", "true");
		localStorage.setItem("user-prefers-locale", "it-IT");
		localStorage.setItem("wolfstar-theme", "dark");

		const { settings } = await setupSettings();

		expect(settings.value).toEqual({
			colorMode: "dark",
			colorTheme: null,
			customTheme: DEFAULT_CUSTOM_THEME,
			darkShade: "ash",
			logDensity: "cozy",
			reduceMotion: true,
			selectedLocale: "it-IT",
			timeFormat: "auto",
		});
		expect(localStorage.getItem("user-prefers-reduced-motion")).toBeNull();
		expect(localStorage.getItem("user-prefers-locale")).toBeNull();
	});

	it("persists color-mode changes after the first consumer unmounts", async () => {
		const settingsModule = await import("~/composables/useSettings");
		settingsModule.resetSettingsStateForTests();

		// The first consumer creates the shared settings ref, then unmounts. Its
		// disposal must not tear down the localStorage persistence watcher.
		const first = await mountSuspended(
			defineComponent({
				setup() {
					settingsModule.useSettings();
					return () => null;
				},
			}),
		);
		first.unmount();

		let colorMode: ReturnType<typeof settingsModule.useAppColorMode> | undefined;
		await mountSuspended(
			defineComponent({
				setup() {
					colorMode = settingsModule.useAppColorMode();
					return () => null;
				},
			}),
		);

		colorMode!.setColorMode("light");
		await nextTick();

		expect(colorMode!.preference.value).toBe("light");
		expect(lastPersistedSettings()).toMatchObject({ colorMode: "light" });
	});

	it("updates preferred locale through the shared settings object", async () => {
		const settingsModule = await import("~/composables/useSettings");
		settingsModule.resetSettingsStateForTests();
		let composable:
			| {
					preferredLocale: ReturnType<typeof settingsModule.usePreferredLocale>;
					settings: ReturnType<typeof settingsModule.useSettings>;
			  }
			| undefined;

		const TestComponent = defineComponent({
			setup() {
				composable = {
					preferredLocale: settingsModule.usePreferredLocale(),
					settings: settingsModule.useSettings(),
				};
				return () => null;
			},
		});

		await mountSuspended(TestComponent);

		composable!.preferredLocale.setPreferredLocale("es-ES");

		expect(composable!.preferredLocale.preferredLocale.value).toBe("es-ES");
		expect(composable!.settings.settings.value.selectedLocale).toBe("es-ES");
	});

	it("persists midnight when setColorMode runs", async () => {
		const settingsModule = await import("~/composables/useSettings");
		settingsModule.resetSettingsStateForTests();
		let colorModeApi: ReturnType<typeof settingsModule.useAppColorMode> | undefined;

		await mountSuspended(
			defineComponent({
				setup() {
					colorModeApi = settingsModule.useAppColorMode();
					return () => null;
				},
			}),
		);

		colorModeApi!.setColorMode("midnight");
		await nextTick();

		expect(colorModeApi!.preference.value).toBe("midnight");
		expect(lastPersistedSettings()).toMatchObject({ colorMode: "midnight" });
	});
});

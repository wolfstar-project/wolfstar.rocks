import { STALE_RELOAD_COOLDOWN_MS, STALE_RELOAD_STORAGE_KEY } from "#shared/utils/stale-build";
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface ToastOptions {
	actions: { label: string; onClick: () => void }[];
	id: string;
	title: string;
}

describe("stale-build.client plugin", () => {
	type StaleBuild = { recover: (reason: "api" | "chunk" | "return") => Promise<void> };
	type PluginDefinition = {
		setup: (nuxtApp: {
			hook: ReturnType<typeof vi.fn>;
			runWithContext: <T>(fn: () => T) => T;
		}) => {
			provide: { staleBuild: StaleBuild };
		};
	};

	let staleBuild: StaleBuild;
	let capturedHooks: Record<string, () => void>;
	let stateRefs: Map<string, { value: unknown }>;
	let toastAdd: ReturnType<typeof vi.fn<(toast: ToastOptions) => void>>;
	let reloadNuxtApp: ReturnType<typeof vi.fn>;
	let reload: ReturnType<typeof vi.fn>;
	let onLine: { mockReturnValue: (value: boolean) => unknown };

	beforeEach(async () => {
		capturedHooks = {};
		stateRefs = new Map();
		toastAdd = vi.fn();
		reloadNuxtApp = vi.fn();
		reload = vi.fn();
		sessionStorage.clear();

		vi.stubGlobal("defineNuxtPlugin", (definition: PluginDefinition) => definition);
		vi.stubGlobal("useState", (key: string, init: () => unknown) => {
			if (!stateRefs.has(key)) stateRefs.set(key, { value: init() });
			return stateRefs.get(key)!;
		});
		vi.stubGlobal("useToast", () => ({ add: toastAdd }));
		vi.stubGlobal("useI18n", () => ({ ts: (key: string) => key }));
		vi.stubGlobal("reloadNuxtApp", reloadNuxtApp);
		vi.stubGlobal("location", { reload });
		onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);

		vi.resetModules();
		const mod = await import("~/plugins/stale-build.client");
		const plugin = mod.default as unknown as PluginDefinition;
		staleBuild = plugin.setup({
			hook: vi.fn((name: string, fn: () => void) => {
				capturedHooks[name] = fn;
			}),
			runWithContext: (fn) => fn(),
		}).provide.staleBuild;
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("reloads at once when nothing is unsaved", async () => {
		await staleBuild.recover("api");

		expect(reload).toHaveBeenCalledTimes(1);
		expect(toastAdd).not.toHaveBeenCalled();
		expect(sessionStorage.getItem(STALE_RELOAD_STORAGE_KEY)).not.toBeNull();
	});

	it("reloads once however many requests fail together", async () => {
		await Promise.all([
			staleBuild.recover("api"),
			staleBuild.recover("api"),
			staleBuild.recover("chunk"),
		]);

		expect(reload).toHaveBeenCalledTimes(1);
	});

	it("recovers from a script chunk the server no longer has", () => {
		capturedHooks["app:chunkError"]!();

		return vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
	});

	it("keeps unsaved settings and asks when the page is failing", async () => {
		stateRefs.get("guild:settings:changes")!.value = { "1": { prefix: "!" } };

		await staleBuild.recover("api");

		expect(reload).not.toHaveBeenCalled();
		expect(toastAdd).toHaveBeenCalledTimes(1);
		expect(toastAdd.mock.calls[0]![0]).toMatchObject({
			id: "stale-build",
			title: "pwa.update_available",
		});
	});

	it("keeps a policy card being edited", async () => {
		stateRefs.get("app:antinuke:dirty-policy-cards")!.value = ["mass-ban"];

		await staleBuild.recover("chunk");

		expect(reload).not.toHaveBeenCalled();
		expect(toastAdd).toHaveBeenCalledTimes(1);
	});

	it("holds the update prompt back while the toast is up and lets it return once closed", async () => {
		stateRefs.get("guild:settings:changes")!.value = { "1": { prefix: "!" } };
		await staleBuild.recover("api");

		expect(stateRefs.get("stale-build:asking")!.value).toBe(true);

		(toastAdd.mock.calls[0]![0] as unknown as { "onUpdate:open": (open: boolean) => void })[
			"onUpdate:open"
		](false);

		expect(stateRefs.get("stale-build:asking")!.value).toBe(false);
	});

	it("does not stack asks for requests that fail together, and asks again later", async () => {
		vi.useFakeTimers();
		stateRefs.get("guild:settings:changes")!.value = { "1": { prefix: "!" } };

		await staleBuild.recover("api");
		await staleBuild.recover("api");
		expect(toastAdd).toHaveBeenCalledTimes(1);

		vi.advanceTimersByTime(10_000);
		await staleBuild.recover("api");
		expect(toastAdd).toHaveBeenCalledTimes(2);
		vi.useRealTimers();
	});

	it("keeps the page while a dialog is open", async () => {
		document.body.innerHTML = '<div role="dialog">editor</div>';

		await staleBuild.recover("return");

		expect(reload).not.toHaveBeenCalled();
		document.body.innerHTML = "";
	});

	it("reloads with the staged edits when the person accepts the toast", async () => {
		stateRefs.get("guild:settings:changes")!.value = { "1": { prefix: "!" } };
		await staleBuild.recover("api");

		toastAdd.mock.calls[0]![0].actions[0]!.onClick();

		await vi.waitFor(() =>
			expect(reloadNuxtApp).toHaveBeenCalledWith({ force: true, persistState: true }),
		);
		// The flag rides through `persistState`, so it must be down before the reload.
		expect(stateRefs.get("stale-build:asking")!.value).toBe(false);
	});

	it("stays quiet when a tab that still works is merely returned to", async () => {
		stateRefs.get("guild:settings:changes")!.value = { "1": { prefix: "!" } };

		await staleBuild.recover("return");

		expect(reload).not.toHaveBeenCalled();
		expect(toastAdd).not.toHaveBeenCalled();
	});

	it("does not reload again right after a reload that did not help", async () => {
		sessionStorage.setItem(STALE_RELOAD_STORAGE_KEY, String(Date.now() - 1_000));

		await staleBuild.recover("api");

		expect(reload).not.toHaveBeenCalled();
		expect(toastAdd).toHaveBeenCalledTimes(1);
	});

	it("reloads again once the cooldown has passed", async () => {
		sessionStorage.setItem(
			STALE_RELOAD_STORAGE_KEY,
			String(Date.now() - STALE_RELOAD_COOLDOWN_MS - 1),
		);

		await staleBuild.recover("api");

		expect(reload).toHaveBeenCalledTimes(1);
	});

	it("does nothing while offline, where a reload would show the browser's error page", async () => {
		onLine.mockReturnValue(false);

		await staleBuild.recover("api");

		expect(reload).not.toHaveBeenCalled();
		expect(toastAdd).not.toHaveBeenCalled();
	});
});

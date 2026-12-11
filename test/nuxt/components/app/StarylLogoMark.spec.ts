import { AppStarylLogoMark } from "#components";
import { renderToString } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSSRApp, nextTick } from "vue";

/**
 * Substrings Vue logs (dev build) when the client render does not match the
 * server-rendered DOM. Mirrors the e2e fixture in test/e2e/test-utils.ts.
 */
const HYDRATION_MISMATCH_PATTERNS = [
	"Hydration completed but contains mismatches",
	"Hydration text content mismatch",
	"Hydration node mismatch",
	"Hydration children mismatch",
	"Hydration attribute mismatch",
	"Hydration class mismatch",
	"Hydration style mismatch",
];

const mountedContainers: Array<HTMLElement> = [];

function createContainer(): HTMLElement {
	const container = document.createElement("div");
	document.body.append(container);
	mountedContainers.push(container);
	return container;
}

afterEach(() => {
	for (const container of mountedContainers) {
		container.remove();
	}
	mountedContainers.length = 0;
	vi.restoreAllMocks();
});

// Accessibility audits for AppStarylLogoMark live in test/nuxt/a11y.spec.ts.
describe("AppStarylLogoMark", () => {
	describe("hydration", () => {
		it("hydrates server-rendered markup without mismatch warnings", async () => {
			const consoleMessages: Array<string> = [];
			const collect = (...args: Array<unknown>) => {
				consoleMessages.push(args.map(String).join(" "));
			};
			vi.spyOn(console, "warn").mockImplementation(collect);
			vi.spyOn(console, "error").mockImplementation(collect);

			const html = await renderToString(AppStarylLogoMark);

			const container = createContainer();
			container.innerHTML = html;

			// createSSRApp().mount() hydrates the existing DOM instead of mounting fresh,
			// so any server/client divergence surfaces as a Vue hydration warning.
			const app = createSSRApp(AppStarylLogoMark);
			app.mount(container);
			await nextTick();

			const hydrationWarnings = consoleMessages.filter((message) =>
				HYDRATION_MISMATCH_PATTERNS.some((pattern) => message.includes(pattern)),
			);
			expect(hydrationWarnings).toEqual([]);

			app.unmount();
		});

		it("hydrates cleanly when a custom class is provided", async () => {
			const consoleMessages: Array<string> = [];
			const collect = (...args: Array<unknown>) => {
				consoleMessages.push(args.map(String).join(" "));
			};
			vi.spyOn(console, "warn").mockImplementation(collect);
			vi.spyOn(console, "error").mockImplementation(collect);

			const props = { class: "h-14 w-auto" };
			const html = await renderToString(AppStarylLogoMark, { props });

			const container = createContainer();
			container.innerHTML = html;

			const app = createSSRApp(AppStarylLogoMark, props);
			app.mount(container);
			await nextTick();

			const hydrationWarnings = consoleMessages.filter((message) =>
				HYDRATION_MISMATCH_PATTERNS.some((pattern) => message.includes(pattern)),
			);
			expect(hydrationWarnings).toEqual([]);
			expect(container.querySelector("svg")?.getAttribute("class")).toBe("h-14 w-auto");

			app.unmount();
		});
	});
});

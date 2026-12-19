import { describe, expect, it } from "vitest";
import { isHeadlessBrowser } from "~/utils/automated-browser";

describe("isHeadlessBrowser", () => {
	// WOLFSTAR-ROCKS-80 and WOLFSTAR-ROCKS-82: Cloudflare answers 403 to the
	// chunks a headless crawler asks for, and its errors reached Sentry.
	it("matches headless Chrome", () => {
		expect(
			isHeadlessBrowser(
				"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/150.0.0.0 Safari/537.36",
			),
		).toBe(true);
	});

	it("does not match a visitor's Chrome", () => {
		expect(
			isHeadlessBrowser(
				"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36",
			),
		).toBe(false);
	});
});

import type { Page } from "@playwright/test";
import { expect, test } from "./test-utils.ts";

declare global {
	interface Window {
		__hydrationEnded?: boolean;
	}
}

/**
 * Answers the session at once, and ends hydration only after the app has read
 * the answer. On a fast connection that order happens by chance.
 */
async function answerSessionBeforeHydrationEnds(page: Page): Promise<void> {
	await page.route("**/api/auth/get-session*", (route) =>
		route.fulfill({ status: 200, contentType: "application/json", body: "null" }),
	);
	await page.addInitScript(() => {
		const timer = setInterval(() => {
			const app = window.useNuxtApp?.();
			if (!app) {
				return;
			}
			clearInterval(timer);

			const endHydration = app.deferHydration();
			// The module asks for the session in `app:mounted`, and the hook waits for it.
			app.hooks.afterEach(async ({ name }) => {
				if (name !== "app:mounted") {
					return;
				}
				await endHydration();
				requestAnimationFrame(() => {
					window.__hydrationEnded = true;
				});
			});
		}, 0);
	});
}

// A prerendered page does not know its reader, so the header shows a skeleton
// until the session answers. The guest must get the buttons in either order.
test.describe("shows the sign-in button when the session answers before hydration ends", () => {
	for (const path of ["/", "/commands"]) {
		test(`${path}`, async ({ page }) => {
			await answerSessionBeforeHydrationEnds(page);
			await page.goto(path);
			await page.waitForFunction(() => window.__hydrationEnded);

			await expect(
				page.getByRole("banner").getByRole("link", { name: "Sign in with Discord" }),
			).toBeVisible();
		});
	}
});

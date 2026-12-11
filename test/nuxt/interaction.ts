import type { Window } from "happy-dom";

export { default as userEvent } from "@testing-library/user-event";

/**
 * Most Nuxt specs run in happy-dom, which has no layout: this stands in for the
 * `page` of Vitest's browser mode. A spec that measures layout runs in Chromium
 * instead, as a `*.browser.spec.ts` file.
 */
export const page = {
	/** Resizes the window, so media queries and `resize` listeners see the new size. */
	async viewport(width: number, height: number): Promise<void> {
		(window as unknown as Window).happyDOM.setViewport({ height, width });
		await new Promise((resolve) => setTimeout(resolve, 0));
	},
};

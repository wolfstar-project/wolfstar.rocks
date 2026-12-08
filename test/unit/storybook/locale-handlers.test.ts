import { setupServer } from "msw/node";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handlers } from "../../../app/storybook/mocks/handlers";
import { currentLocales } from "../../../config/i18n";

const server = setupServer(...handlers);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());

describe("Storybook locale requests", () => {
	it.each([
		["index", "en-US", "Sign in"],
		["__root", "en-US", "Sign in"],
		["index", "it-IT", "Accedi"],
		["__root", "it-IT", "Accedi"],
		["wolfstar", "en-GB", "Sign in"],
	])("serves %s messages in %s", async (page, locale, signIn) => {
		const response = await fetch(
			`http://storybook.test/_locales/${page}/${locale}/data.json?v=build`,
		);
		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({ header: { sign_in: signIn } });
	});

	it.each(currentLocales)("loads the global dictionary for $code", async ({ code }) => {
		const response = await fetch(`http://storybook.test/_locales/index/${code}/data.json`);
		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			header: { sign_in: expect.any(String) },
			marketing: { wolfstar: { hero: { title: expect.any(String) } } },
		});
	});

	it("keeps English fallback copy for an untranslated nested key", async () => {
		const response = await fetch("http://storybook.test/_locales/index/it-IT/data.json");
		expect(await response.json()).toMatchObject({
			marketing: {
				other_apps: {
					staryl_description:
						"Staryl brings Twitch, feed, and social account notifications into Discord.",
				},
			},
		});
	});

	it("returns 404 for an unknown language", async () => {
		const response = await fetch("http://storybook.test/_locales/index/unknown/data.json");
		expect(response.status).toBe(404);
	});
});

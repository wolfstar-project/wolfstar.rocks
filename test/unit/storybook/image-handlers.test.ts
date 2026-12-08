import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handlers } from "../../../app/storybook/mocks/handlers";

// The static host serves the original files, as Chromatic does.
const server = setupServer(
	...handlers,
	http.get("http://storybook.test/avatars/staryl.png", () => HttpResponse.text("staryl-bytes")),
	http.get("http://storybook.test/avatars/wolfstar.png", () =>
		HttpResponse.text("wolfstar-bytes"),
	),
	http.get("http://other-host.test/x.png", () => HttpResponse.text("foreign")),
	http.get("http://storybook.test/other-host.test/x.png", () => HttpResponse.text("local")),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());

describe("Storybook image requests", () => {
	it.each([
		["/_ipx/s_40x40/avatars/staryl.png", "staryl-bytes"],
		["/_ipx/_/avatars/wolfstar.png", "wolfstar-bytes"],
		["/_ipx/w_96&f_webp/avatars/wolfstar.png", "wolfstar-bytes"],
	])("serves the original file for %s", async (path, body) => {
		const response = await fetch(`http://storybook.test${path}`);
		expect(response.status).toBe(200);
		expect(await response.text()).toBe(body);
	});

	it("keeps a leading-slash path on the Storybook host", async () => {
		const response = await fetch("http://storybook.test/_ipx/_//other-host.test/x.png");
		expect(await response.text()).toBe("local");
	});
});

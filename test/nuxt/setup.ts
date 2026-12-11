import { HttpResponse, http } from "msw";
import { afterAll, vi } from "vitest";
import { server } from "./msw";
import { PAGE, localeCodes, resolveMessages } from "./setup-common";

// Node resolves `@sentry/nuxt` to its server build, which has no session replay;
// in the browser with no DSN set up, there is none either.
vi.mock("@sentry/nuxt", async (importOriginal) => ({
	...(await importOriginal<typeof import("@sentry/nuxt")>()),
	getReplay: () => undefined,
}));

// A locale the app switches to is fetched from the MSW server.
server.use(
	http.get(`/_locales/${PAGE}/:code/data.json`, async ({ params }) => {
		const code = String(params.code);
		if (!localeCodes.has(code)) return new HttpResponse(null, { status: 404 });
		return HttpResponse.json(await resolveMessages(code));
	}),
);

// The server outlives a spec file: drop the handlers this file added.
afterAll(() => {
	server.resetHandlers();
});

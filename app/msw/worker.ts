import { handlers } from "../storybook/mocks/handlers.ts";

// One handler list serves Storybook, the dev server and the tests. A request with no
// handler goes to the real API, so a partial mock never hides a route.
export default defineNuxtMswWorkerOption(() => ({
	handlers,
	workerOptions: { onUnhandledFrame: "bypass" },
}));

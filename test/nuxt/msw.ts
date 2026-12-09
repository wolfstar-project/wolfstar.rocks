import type { SetupServer } from "msw/node";
import { setupNuxtMswServer } from "@redstardev/nuxt-msw/test-utils";
import { HTTPError, type createError } from "h3";
import { HttpResponse, http, type JsonBodyType } from "msw";

const holder = globalThis as typeof globalThis & { __wolfstarMswServer?: SetupServer };

/**
 * The MSW server every Nuxt spec mocks the API through. `setupNuxtMswServer()`
 * points the app's `$fetch` at the server's interceptors, so a request from a
 * component or a composable reaches the handlers a spec adds with
 * `server.use()`.
 *
 * A handler added later wins over an earlier one for the same request, and
 * stays for the rest of the spec file. A spec that needs a clean slate between
 * tests calls `server.resetHandlers()` itself.
 *
 * The Nuxt environment resets the module registry between the setup file and
 * the spec, so this module runs twice in one environment: the server is kept on
 * the global object, or the second run would patch `fetch` a second time.
 */
export const server: SetupServer = (holder.__wolfstarMswServer ??= await startServer());

/**
 * happy-dom's `Request` is the global one, so the request MSW builds carries a
 * happy-dom `AbortSignal`. Node's `fetch`, which reaches MSW's interceptors,
 * refuses any signal that is not its own. This hands it a Node signal that
 * aborts with the original one.
 */
function toNodeSignal(signal: AbortSignal | null | undefined): AbortSignal | undefined {
	if (!signal) return undefined;
	const controller = new AbortController();
	if (signal.aborted) controller.abort(signal.reason);
	else signal.addEventListener("abort", () => controller.abort(signal.reason), { once: true });
	return controller.signal;
}

function bridgeAbortSignals(): void {
	const baseFetch = globalThis.fetch;
	globalThis.fetch = (input, init) =>
		baseFetch(input, init?.signal ? { ...init, signal: toNodeSignal(init.signal) } : init);
}

async function startServer(): Promise<SetupServer> {
	bridgeAbortSignals();
	const started = await setupNuxtMswServer({
		// Without a base URL, nuxt-msw hands a relative `$fetch` to the test h3 stub,
		// which answers 404 for every path it has no endpoint for.
		baseURL: location.origin,
		// A same-origin request no handler answers gets the 404 the app would get
		// from Nitro, instead of reaching the network.
		handlers: [http.all(`${location.origin}/*`, () => new HttpResponse(null, { status: 404 }))],
		serverOptions: { onUnhandledFrame: "bypass" },
	});
	// MSW redefines `fetch` without `writable: true`. The skew protection plugin
	// wraps `globalThis.fetch` by assignment, which then throws while the app boots.
	const descriptor = Object.getOwnPropertyDescriptor(globalThis, "fetch");
	if (descriptor?.configurable && descriptor.writable === false) {
		Object.defineProperty(globalThis, "fetch", { ...descriptor, writable: true });
	}
	return started;
}

/**
 * The response Nitro sends for a thrown `createError()`: the same status and
 * the same JSON body, so the app reads `data`, `status` and `message` off it as
 * it does in production. A handler returns it, or throws it to stop early.
 */
export function errorResponse(
	details: Parameters<typeof createError>[0],
): HttpResponse<JsonBodyType> {
	const error = new HTTPError(details);
	return HttpResponse.json<JsonBodyType>(error.toJSON(), {
		status: error.status,
		statusText: error.statusText,
	});
}

/**
 * Answers the data `handler` returns as JSON. A `Response` it throws, such as
 * one from `errorResponse()`, is answered as it is.
 */
export function jsonResolver<Body extends JsonBodyType>(
	handler: (request: Request) => Body | Promise<Body>,
): (info: { request: Request }) => Promise<HttpResponse<Body>> {
	return async ({ request }) => HttpResponse.json<Body>(await handler(request));
}

/**
 * Matches `path` as written. MSW reads `*` and `:name` in a path as patterns,
 * and a command rule's target can be `*`.
 */
export function exactPath(path: string): RegExp {
	return new RegExp(`${path.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
}

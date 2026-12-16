import { definePlugin as defineNitroPlugin } from "nitro";
import { type H3EventContext, getEventContext } from "nitro/h3";
import { isRefusal } from "~~/server/utils/sentry/expected-errors";

/**
 * Logs the requests the app refused on purpose at warn. evlog logs a request
 * that ends in an error at error, so every 409 from the skew guard, 429 from
 * the rate limiter and 404 for an unknown route became a Worker issue.
 *
 * evlog's own `error` hook emits the event, so this one must run first. Nitro
 * v3 runs the plugins in order and waits for each: `nuxt.config.ts` lists this
 * one in `nitro.plugins`, ahead of evlog's, which is why it is not in
 * `server/plugins/`.
 */
export default defineNitroPlugin((nitroApp) => {
	nitroApp.hooks.hook("error", (error, { event }) => {
		if (event && isRefusal(error)) getEventContext<H3EventContext>(event).log?.setLevel("warn");
	});
});

import type { AuditableLogger } from "evlog";
import { createDatabase } from "#server/database/prisma";
import {
	forgetRequestDatabase,
	rememberRequestDatabase,
} from "#server/utils/audit/request-database";
import { definePlugin as defineNitroPlugin } from "nitro";
import { type H3Event, isEvent } from "nitro/h3";
import { runtime } from "std-env";
import { CLOUDFLARE_BINDINGS } from "~~/config/cloudflare";

function isHyperdrive(value: unknown): value is { connectionString: string } {
	return (
		typeof value === "object" &&
		value !== null &&
		"connectionString" in value &&
		typeof value.connectionString === "string"
	);
}

function hyperdriveConnectionString(cloudflare: unknown): string | undefined {
	const env: unknown =
		typeof cloudflare === "object" && cloudflare !== null && "env" in cloudflare
			? cloudflare.env
			: undefined;
	const binding: unknown =
		typeof env === "object" && env !== null
			? Reflect.get(env, CLOUDFLARE_BINDINGS.database)
			: undefined;
	return isHyperdrive(binding) ? binding.connectionString : undefined;
}

/**
 * The ID evlog gives a request, which the drain reads back as
 * `ctx.request.requestId`. Once evlog's request hook has run, its logger holds
 * it. Before, it is the one evlog will pick: Cloudflare's ray on Workers, else
 * `event.context.requestId`, which is set here so evlog takes the same.
 */
function evlogRequestId(event: H3Event): string {
	const logger = event.context.log as { getContext?: () => { requestId?: unknown } } | undefined;
	const fromLogger = logger?.getContext?.().requestId;
	if (typeof fromLogger === "string") return fromLogger;

	const ray = event.headers?.get("cf-ray");
	if (ray) return ray;
	event.context.requestId ??= crypto.randomUUID();
	return event.context.requestId;
}

/**
 * On Cloudflare Workers, gives each request its own database client, made from
 * the Hyperdrive binding. The client connects lazily, on the request's first
 * query. Idle connections are never timed out (`0`), since that timer would
 * fire during another request; the runtime closes the request's sockets when
 * the request, and what it hands to `waitUntil`, is done.
 *
 * A request made inside another one with the global `$fetch`, as the
 * translations and the icons are during server rendering, carries no bindings
 * and gets no client. The hook must not throw for it: Nitro would skip the
 * `request` hooks after this one, evlog's among them, and the request would
 * fail for want of a logger.
 */
export default defineNitroPlugin((nitroApp) => {
	if (runtime !== "workerd") return;

	nitroApp.hooks.hook("request", (event) => {
		if (!isEvent(event)) return;
		const url = hyperdriveConnectionString(event.req.runtime?.cloudflare);
		if (url === undefined) return;
		// No check of the contract against the database: on a client per request it
		// would add three round trips to each one. `contract-pin.spec.ts` holds the
		// contract to the one the bot migrated the database to instead.
		const database = createDatabase(url, {
			idleTimeoutMillis: 0,
			verifyContractSignature: false,
		});
		event.context.database = database;

		// The audit drain finds the client by the ID evlog gives the request
		// (see `request-database.ts`), so the key is that ID, whichever of the
		// two request hooks ran first.
		const requestId = evlogRequestId(event);
		event.context.databaseRequestId = requestId;
		rememberRequestDatabase(requestId, database);
	});

	// A request is done with its client once it has answered, unless it logged
	// an audit event: the drain still writes that one with it, and lets it go
	// itself (`evlog-drain.ts`). Anything else would keep it past its request.
	nitroApp.hooks.hook("response", (_response, event) => {
		if (!isEvent(event)) return;
		const requestId = event.context.databaseRequestId;
		if (typeof requestId !== "string") return;
		const logger = event.context.log as { getContext?: () => { audit?: unknown } } | undefined;
		if (logger?.getContext?.().audit === undefined) forgetRequestDatabase(requestId);
	});
});

// h3 v2 types an undeclared key of the context as `unknown`.
declare module "h3" {
	interface H3EventContext {
		/** The request's logger, which evlog sets from its own `request` hook. */
		log?: AuditableLogger;
		/** The ID of the request, when evlog has not given it one yet. */
		requestId?: string;
	}
}

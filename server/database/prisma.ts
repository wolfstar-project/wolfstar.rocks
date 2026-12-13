import type { Contract, Models } from "#server/database/generated/prisma/contract";
import { AsyncLocalStorage } from "node:async_hooks";
import contractJson from "#server/database/generated/prisma/contract.json" with { type: "json" };
import { lints } from "@prisma/orm-postgres/family-runtime";
import postgres from "@prisma/orm-postgres/runtime";
import { useRequest } from "nitro/context";
import { H3Event } from "nitro/h3";
import { typedRuntimeDescriptor } from "prisma-orm-extension-typed-json/runtime";
import { runtime } from "std-env";

/**
 * Prisma ORM 8 client for the database this app shares with the WolfStar bot.
 *
 * Wired the way the bot's `projects/database` package wires its own
 * (wolfstar-project/wolfstar, V7): the same contract, the typed-JSON extension
 * for the columns that hold structured values, and the lint middleware.
 */
export function createDatabase(
	url: string | undefined,
	options: { idleTimeoutMillis?: number; verifyMarker?: false } = {},
) {
	const { idleTimeoutMillis, verifyMarker } = options;
	return postgres<Contract>({
		// `undefined`, never `""`: the factory connects lazily and accepts a missing
		// URL (it only throws once a query needs a connection), but it rejects an
		// empty string outright. Prerendering imports this module at build time,
		// where `DATABASE_URL` is not set.
		url,
		contractJson,
		extensions: [typedRuntimeDescriptor],
		// Refuses a `DELETE` or an `UPDATE` without a `WHERE` before it reaches the database:
		middleware: [lints()],
		...(idleTimeoutMillis === undefined ? {} : { poolOptions: { idleTimeoutMillis } }),
		// By default the first query of a client waits for three others that check the database
		// against the contract (`information_schema.tables`, `information_schema.columns` and
		// `prisma_contract.marker`). A client per request pays them on every request:
		...(verifyMarker === undefined ? {} : { verifyMarker }),
	});
}

export type Database = ReturnType<typeof createDatabase>;

declare module "h3" {
	interface H3EventContext {
		/** The request's database client, set by `server/plugins/database.ts` on Cloudflare Workers. */
		database?: Database;
	}
}

/**
 * Cloudflare Workers refuse I/O across requests: a connection opened while
 * serving one request cannot be used by the next. There each request gets its
 * own client, which `server/plugins/database.ts` makes from the Hyperdrive
 * binding and keeps on the event, and which `useRequest()` finds here through
 * Nitro's async context.
 */
/**
 * The client of a request whose work runs on after its response, such as a
 * stale cache entry rebuilt behind it. Nitro holds its request context behind a
 * weak reference, so once the response is out the context can be collected and
 * `useRequest()` throws. This store holds the client itself, for as long as the
 * work it wraps runs.
 */
const pinnedDatabase = new AsyncLocalStorage<Database>();

export function withPinnedDatabase<T>(database: Database | undefined, run: () => T): T {
	return database === undefined ? run() : pinnedDatabase.run(database, run);
}

function requestDatabase(): Database {
	const pinned = pinnedDatabase.getStore();
	if (pinned) {
		return pinned;
	}
	const { database } = new H3Event(useRequest()).context;
	if (!database) {
		throw new Error(
			"[database] the request has no database client: it carries no Hyperdrive binding, as a request made with the global $fetch does not (use event.$fetch)",
		);
	}
	return database;
}

export function requestScopedDatabase(): Database {
	return new Proxy({} as Database, {
		get(_target, property) {
			const database = requestDatabase();
			const value: unknown = Reflect.get(database, property, database);
			return typeof value === "function" ? value.bind(database) : value;
		},
	});
}

export const db: Database =
	runtime === "workerd"
		? requestScopedDatabase()
		: createDatabase(process.env.DATABASE_URL || undefined);

export type { Contract, Models };

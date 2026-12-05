import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const origin = new URL(process.argv[2] ?? "http://localhost:3000");
const methods = new Set(["get", "head", "post", "put", "patch", "delete", "options", "trace"]);

async function readDocument(path) {
	const response = await fetch(new URL(path, origin));
	assert.ok(response.ok, path + " returned HTTP " + response.status);
	const document = await response.json();
	assert.match(document.openapi, /^3\.1\./);
	return document;
}

const [dashboard, auth] = await Promise.all([
	readDocument("/_openapi.json"),
	readDocument("/api/auth/open-api/generate-schema"),
]);
const paths = {};
const apiDirectory = fileURLToPath(new URL("../server/api/", import.meta.url));
for (const file of await readdir(apiDirectory, { recursive: true })) {
	if (!file.endsWith(".ts")) continue;
	const match = /^(.*)\.(get|head|post|put|patch|delete|options|trace)\.ts$/.exec(file);
	const relative = match?.[1] ?? file.slice(0, -3);
	const method = match?.[2] ?? "get";
	const path = ("/api/" + relative).replace(/\/index$/, "").replace(/\[(\w+)\]/g, "{$1}");
	const operation = dashboard.paths[path]?.[method];
	assert.ok(
		operation?.operationId,
		"Missing operation for " + method + " " + path + " (" + file + ")",
	);
	if (!match) {
		assert.equal(
			file,
			"guilds/[guild]/members/index.ts",
			"Review method-neutral handler " + file,
		);
		operation["x-method-neutral"] = true;
	}
	(paths[path] ??= {})[method] = operation;
}

// Better Auth registers one Nitro catch-all; only its generator knows the individual operations.
for (const [relative, item] of Object.entries(auth.paths)) {
	const path = "/api/auth" + relative;
	for (const [method, operation] of Object.entries(item)) {
		if (!methods.has(method)) continue;
		assert.ok(!paths[path]?.[method], "Overlapping operation " + method + " " + path);
		(paths[path] ??= {})[method] = operation;
	}
}
assert.ok(paths["/api/auth/get-session"]?.get, "Better Auth session operation is missing");

// Module-owned routes have no application-level contract. Require review if the inventory changes.
const modulePaths = new Set([
	"/api/auth/{*param1}",
	"/api/_better-auth/config",
	"/api/_nuxt_icon/{collection}",
	"/api/component-meta",
	"/api/component-meta.json",
	"/api/component-meta/{component}",
	"/api/component-meta/{component}?",
]);
for (const [path, item] of Object.entries(dashboard.paths)) {
	if (!(path === "/api" || path.startsWith("/api/"))) continue;
	if (modulePaths.has(path)) continue;
	for (const method of Object.keys(item).filter((key) => methods.has(key))) {
		assert.ok(paths[path]?.[method], "Unclassified Nitro operation " + method + " " + path);
	}
}

const components = structuredClone(dashboard.components ?? {});
for (const [section, entries] of Object.entries(auth.components ?? {})) {
	const target = (components[section] ??= {});
	for (const [name, value] of Object.entries(entries)) {
		assert.ok(!Object.hasOwn(target, name), "Duplicate component " + section + "/" + name);
		target[name] = value;
	}
}
const operationIds = new Set();
for (const [path, item] of Object.entries(paths)) {
	for (const [method, operation] of Object.entries(item)) {
		const label = method + " " + path;
		assert.ok(
			operation.responses && Object.keys(operation.responses).length,
			"Missing responses for " + label,
		);
		if (operation.operationId) {
			assert.ok(
				!operationIds.has(operation.operationId),
				"Duplicate operationId in " + label,
			);
			operationIds.add(operation.operationId);
		}
		for (const [, name] of path.matchAll(/\{([^}]+)\}/g)) {
			assert.ok(
				operation.parameters?.some((p) => p.in === "path" && p.name === name && p.required),
				"Missing path parameter in " + label,
			);
		}
	}
}
const document = {
	openapi: "3.1.1",
	info: dashboard.info,
	servers: dashboard.servers,
	paths,
	components,
};
process.stdout.write(JSON.stringify(document, null, 2) + "\n");

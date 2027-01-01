import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const { paths } = JSON.parse(await readFile(process.env.OPENAPI_DOCUMENT, "utf8"));
const guild = "/api/guilds/{guild}";

function jsonBody(path, method) {
	return paths[path][method].requestBody.content["application/json"].schema;
}

test("Twitch subscriptions accept online and offline events", () => {
	const schema = jsonBody(guild + "/social/twitch", "post");
	assert.deepEqual(schema.properties.type.enum.toSorted(), ["StreamOffline", "StreamOnline"]);
});

for (const [suffix, method] of [
	["/verification/rules", "post"],
	["/verification/rules/{rule}", "patch"],
]) {
	test(method + " Verification rules accept Kick, Ban and explicit null", () => {
		const schema = jsonBody(guild + suffix, method);
		assert.deepEqual(
			new Set(schema.properties.hardAction.enum),
			new Set(["Kick", "Ban", null]),
		);
		assert.ok(!schema.required?.includes("hardAction"));
	});
}

test("passing a stage requires the JSON body, the row and the stage", () => {
	const path = "/api/verify/{guild}";
	assert.equal(paths[path].post.requestBody.required, true);
	assert.deepEqual(jsonBody(path, "post").required.toSorted(), ["memberRowId", "stageId"]);
});

test("operation descriptions contain no source comments or declarations", () => {
	for (const [path, operations] of Object.entries(paths)) {
		for (const [method, operation] of Object.entries(operations)) {
			assert.doesNotMatch(
				operation.description ?? "",
				/\/\*|\*\/|\b(?:const|let)\s+\w+\s*=|\bfunction\s+\w+\s*\(/,
				method + " " + path,
			);
		}
	}
});

test("Anti-Nuke policies take the four punishments, and a duration only a timeout needs", () => {
	const schema = jsonBody(guild + "/antinuke/policies/{category}", "put");
	assert.deepEqual(
		new Set(schema.properties.punishment.enum),
		new Set(["StripRoles", "Timeout", "Kick", "Ban"]),
	);
	assert.deepEqual(schema.required.toSorted(), ["enabled", "punishment", "threshold", "window"]);
	assert.ok(!schema.required.includes("duration"));
});

test("every write of the Anti-Nuke documents the 403 for a user who is not trusted", () => {
	for (const [suffix, method] of [
		["/antinuke/policies/{category}", "put"],
		["/antinuke/policies/{category}", "delete"],
		["/settings", "patch"],
	]) {
		assert.ok(paths[guild + suffix][method].responses["403"], method + " " + suffix);
	}
});

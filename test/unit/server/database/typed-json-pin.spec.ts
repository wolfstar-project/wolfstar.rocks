import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (directory: string) =>
	Object.fromEntries(
		readdirSync(directory).map((name) => [
			name,
			readFileSync(resolve(directory, name), "utf8"),
		]),
	);

describe("typed-JSON extension", () => {
	it("is the one of the pinned bot commit", () => {
		const root = resolve(import.meta.dirname, "../../../..");
		// They differ after a submodule bump: copy the bot's directory over this one.
		expect(read(resolve(root, "server/database/typed-json"))).toStrictEqual(
			read(resolve(root, "vendor/wolfstar/projects/database/src/typed-json")),
		);
	});
});

import {
	antiNukeErrors,
	commandPermissionErrors,
	commandRuleErrors,
	honeypotErrors,
	verificationErrors,
} from "#shared/errors";
import { describe, expect, it } from "vitest";

const PREFIX = /^[a-z]+(?:\.[a-z]+)*$/;
const KEY = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/;

const ERROR_CATALOGS = {
	antiNukeErrors,
	commandPermissionErrors,
	commandRuleErrors,
	honeypotErrors,
	verificationErrors,
};

/** The keys of a catalog; its `_prefix` and `_codes` are not enumerable. */
const keysOf = (catalog: object) => Object.keys(catalog);

describe.each(Object.entries(ERROR_CATALOGS))("%s", (_name, catalog) => {
	it("has a lower.dot.case prefix and UPPER_SNAKE_CASE keys", () => {
		expect(catalog._prefix).toMatch(PREFIX);
		for (const key of keysOf(catalog)) expect(key).toMatch(KEY);
	});

	it("puts `${prefix}.${KEY}` on the wire", () => {
		const factories = catalog as unknown as Record<string, { code: string }>;
		for (const key of keysOf(catalog)) {
			expect(factories[key]?.code).toBe(`${catalog._prefix}.${key}`);
		}
	});

	it("answers with an error that carries the catalog's code and status", () => {
		const factories = catalog as unknown as Record<
			string,
			{ code: string; status: number; (): { code?: string; status: number } }
		>;
		for (const key of keysOf(catalog)) {
			const factory = factories[key];
			expect(factory?.()).toMatchObject({ code: factory?.code, status: factory?.status });
		}
	});
});

describe("catalog prefixes", () => {
	it("belong to one catalog each, so no two codes collide", () => {
		const errorPrefixes = Object.values(ERROR_CATALOGS).map((catalog) => catalog._prefix);
		expect(new Set(errorPrefixes).size).toBe(errorPrefixes.length);

		const codes = Object.values(ERROR_CATALOGS).flatMap((catalog) => catalog._codes);
		expect(new Set(codes).size).toBe(codes.length);
	});
});

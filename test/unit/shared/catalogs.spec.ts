import { authAudit, guildAudit, userAudit } from "#shared/audit/actions";
import {
	commandPermissionErrors,
	commandRuleErrors,
	honeypotErrors,
	joinGuardErrors,
} from "#shared/errors";
import { describe, expect, it } from "vitest";

const PREFIX = /^[a-z]+(?:\.[a-z]+)*$/;
const KEY = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/;

const ERROR_CATALOGS = {
	commandPermissionErrors,
	commandRuleErrors,
	honeypotErrors,
	joinGuardErrors,
};
const AUDIT_CATALOGS = { guildAudit, userAudit, authAudit };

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

describe.each(Object.entries(AUDIT_CATALOGS))("%s", (_name, catalog) => {
	it("has a lower.dot.case prefix and UPPER_SNAKE_CASE keys", () => {
		expect(catalog._prefix).toMatch(PREFIX);
		for (const key of keysOf(catalog)) expect(key).toMatch(KEY);
	});

	it("puts `${prefix}.${KEY}` on the wire", () => {
		const factories = catalog as unknown as Record<string, { action: string }>;
		for (const key of keysOf(catalog)) {
			expect(factories[key]?.action).toBe(`${catalog._prefix}.${key}`);
		}
	});
});

describe("catalog prefixes", () => {
	it("belong to one catalog each, so no two codes collide", () => {
		const errorPrefixes = Object.values(ERROR_CATALOGS).map((catalog) => catalog._prefix);
		const auditPrefixes = Object.values(AUDIT_CATALOGS).map((catalog) => catalog._prefix);
		expect(new Set(errorPrefixes).size).toBe(errorPrefixes.length);
		expect(new Set(auditPrefixes).size).toBe(auditPrefixes.length);

		const codes = Object.values(ERROR_CATALOGS).flatMap((catalog) => catalog._codes);
		expect(new Set(codes).size).toBe(codes.length);
	});
});

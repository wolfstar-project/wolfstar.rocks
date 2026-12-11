import { isCaseHash, parseCaseReference } from "#shared/utils/case-reference";
import { describe, expect, it } from "vitest";

describe("isCaseHash", () => {
	it.each(["a1b2c3d4", "f0000000", "abcdef12"])("accepts the ID %s", (value) => {
		expect(isCaseHash(value)).toBe(true);
	});

	it.each(["", "12345678", "g1b2c3d4", "a1b2c3d", "a1b2c3d45", "A1B2C3D4", "1b2c3d4e"])(
		"refuses %j",
		(value) => {
			expect(isCaseHash(value)).toBe(false);
		},
	);
});

describe("parseCaseReference", () => {
	it("reads an ID, in any letter case and with spaces around it", () => {
		expect(parseCaseReference(" A1B2C3D4 ")).toStrictEqual({ kind: "hash", hash: "a1b2c3d4" });
	});

	it("reads a number, up to the largest the column holds", () => {
		expect(parseCaseReference("7")).toStrictEqual({ kind: "number", number: 7 });
		expect(parseCaseReference("2147483647")).toStrictEqual({
			kind: "number",
			number: 2_147_483_647,
		});
	});

	it("never reads a number as an ID: the first character of an ID is a letter", () => {
		expect(parseCaseReference("12345678")).toStrictEqual({
			kind: "number",
			number: 12_345_678,
		});
	});

	it.each(["0", "-1", "1.5", "abc", "2147483648", "99999999999", "", "g1b2c3d4"])(
		"refuses %j",
		(value) => {
			expect(parseCaseReference(value)).toBeNull();
		},
	);

	it("refuses nothing at all", () => {
		expect(parseCaseReference(undefined)).toBeNull();
		expect(parseCaseReference(null)).toBeNull();
	});
});

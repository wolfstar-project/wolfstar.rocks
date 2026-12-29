/**
 * Scrollbar Guardrail
 *
 * The console draws its scrollbar from the `::-webkit-scrollbar` parts: Discord's
 * thin one, a 5px pill in a 9px track, with no arrows. A browser that is given a `scrollbar-color`
 * ignores those parts and draws its own bar, arrows included. Only Firefox, which
 * has no parts, is given a `scrollbar-color`.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../../..");
const mainCss = readFileSync(join(ROOT, "app/assets/css/main.css"), "utf-8");

/** The source with every `@supports (-moz-appearance: none) { ... }` block cut out. */
function withoutFirefoxBlocks(source: string): string {
	const opener = "@supports (-moz-appearance: none)";
	let rest = source;
	for (let start = rest.indexOf(opener); start !== -1; start = rest.indexOf(opener)) {
		let depth = 0;
		let end = rest.indexOf("{", start);
		for (; end < rest.length; end++) {
			if (rest[end] === "{") depth++;
			else if (rest[end] === "}" && --depth === 0) break;
		}
		rest = rest.slice(0, start) + rest.slice(end + 1);
	}
	return rest;
}

describe("main.css scrollbar", () => {
	it("draws the console's scrollbar from the webkit parts, with no arrows", () => {
		expect(mainCss).toMatch(/\*::-webkit-scrollbar\s*\{[^}]*width:\s*9px/u);
		expect(mainCss).toMatch(/\*::-webkit-scrollbar-button\s*\{[^}]*display:\s*none/u);
		expect(mainCss).toMatch(
			/\*::-webkit-scrollbar-thumb\s*\{[^}]*border:\s*2px solid transparent/u,
		);
		expect(mainCss).toMatch(/\*::-webkit-scrollbar-thumb\s*\{[^}]*border-radius:\s*9999px/u);
	});

	it("gives no scrollbar-color to a browser that draws the parts", () => {
		const withoutComments = withoutFirefoxBlocks(mainCss).replaceAll(/\/\*[\s\S]*?\*\//g, "");

		expect(withoutComments).not.toMatch(/scrollbar-color\s*:/u);
	});

	it("leaves the colour of the scrollbar to Firefox alone", () => {
		const firefox = mainCss.match(
			/@supports \(-moz-appearance: none\)\s*\{[^}]*scrollbar-color:[^;]+;/u,
		);

		expect(firefox).not.toBeNull();
	});
});

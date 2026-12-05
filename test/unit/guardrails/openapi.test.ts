import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const directory = join(import.meta.dirname, "../../../server/api");
const handlers = readdirSync(directory, { recursive: true, encoding: "utf8" }).filter((file) =>
	file.endsWith(".ts"),
);

describe("dashboard OpenAPI coverage", () => {
	it.each(handlers)("%s declares an operation and its inputs", (file) => {
		const source = readFileSync(join(directory, file), "utf8");
		const metadata = source.match(/^defineRouteMeta\(\{([\s\S]*?)^\}\);/m)?.[1];
		expect(metadata).toBeDefined();
		expect(metadata).toMatch(/operationId:\s*"[^"]+"/);
		expect(metadata).toContain("responses:");
		const requirements = [
			[/\bread(?:Validated)?Body\(event/, "requestBody:"],
			[/\bget(?:Validated)?Query\(event/, 'in: "query"'],
			[/^\s*auth: true,/m, "security:"],
		] as const;
		const missing = requirements
			.filter(
				([usesFeature, field]) => usesFeature.test(source) && !metadata?.includes(field),
			)
			.map(([, field]) => field);
		expect(missing).toEqual([]);
	});
});

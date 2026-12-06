import { parseAntiNukeQuery } from "#server/utils/anti-nuke/route";
import { AntiNukeIncidentQuerySchema } from "#shared/schemas/anti-nuke";
import { describe, expect, it } from "vitest";

describe("parseAntiNukeQuery", () => {
	it("reads a valid query and gives the page its default size", () => {
		expect(parseAntiNukeQuery(AntiNukeIncidentQuerySchema, { before: "123" })).toEqual({
			before: "123",
			limit: 20,
		});
	});

	it("refuses a query that is not valid with 400 and one line per issue", () => {
		let thrown: unknown;
		try {
			parseAntiNukeQuery(AntiNukeIncidentQuerySchema, { before: "not-an-id", limit: "500" });
		} catch (error) {
			thrown = error;
		}

		expect(thrown).toMatchObject({
			data: {
				code: "invalid",
				errors: [expect.stringContaining("before:"), expect.stringContaining("limit:")],
			},
			statusCode: 400,
			statusMessage: "Invalid query",
		});
	});
});

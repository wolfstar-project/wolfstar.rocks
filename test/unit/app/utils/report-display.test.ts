import { describe, expect, it } from "vitest";
import { reportTargetName } from "../../../../app/utils/report-display.ts";

describe("reportTargetName", () => {
	it("adds one @ to a bare name", () => {
		expect(reportTargetName("loud-user")).toBe("@loud-user");
	});

	it("keeps one @ when the bot filed the tag with it", () => {
		expect(reportTargetName("@loud-user")).toBe("@loud-user");
		expect(reportTargetName("@@loud-user")).toBe("@loud-user");
	});

	it("keeps the discriminator of an older tag", () => {
		expect(reportTargetName("@Flamey#4794")).toBe("@Flamey#4794");
	});
});

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getNextVersion } from "~~/scripts/next-version";
import { nextPrereleaseTag, obsoletePrereleaseTags } from "~~/scripts/prerelease";

describe("nextPrereleaseTag", () => {
	it("starts at beta.1 for a version with no pre-release", () => {
		expect(nextPrereleaseTag("0.20.0", [])).toBe("v0.20.0-beta.1");
	});

	it("counts on from the highest beta of that version", () => {
		const tags = ["v0.20.0-beta.1", "v0.20.0-beta.2", "v0.20.0-beta.10"];
		expect(nextPrereleaseTag("0.20.0", tags)).toBe("v0.20.0-beta.11");
	});

	it("restarts the count when the next version changes", () => {
		const tags = ["v0.19.2-beta.1", "v0.19.2-beta.2"];
		expect(nextPrereleaseTag("0.20.0", tags)).toBe("v0.20.0-beta.1");
	});

	it("ignores tags that are not betas", () => {
		expect(nextPrereleaseTag("0.20.0", ["v0.20.0", "v0.20.0-rc.1", "v0.20.0-beta.x"])).toBe(
			"v0.20.0-beta.1",
		);
	});

	it("counts the release candidates apart from the betas", () => {
		const tags = ["v0.20.0-beta.7", "v0.20.0-rc.1"];
		expect(nextPrereleaseTag("0.20.0", tags, "rc")).toBe("v0.20.0-rc.2");
		expect(nextPrereleaseTag("0.20.1", tags, "rc")).toBe("v0.20.1-rc.1");
	});

	it("rejects a value that is not a version", () => {
		expect(() => nextPrereleaseTag("next", [])).toThrow("Not a version");
	});
});

describe("obsoletePrereleaseTags", () => {
	const tags = [
		"v0.19.2-beta.3",
		"v0.20.0-beta.1",
		"v0.20.0-beta.2",
		"v0.20.0-rc.1",
		"v0.20.1-beta.1",
		"v0.19.1",
	];

	it("takes the betas and release candidates of the released version and of older ones", () => {
		expect(obsoletePrereleaseTags(tags, "0.20.0")).toEqual([
			"v0.19.2-beta.3",
			"v0.20.0-beta.1",
			"v0.20.0-beta.2",
			"v0.20.0-rc.1",
		]);
	});

	it("keeps the betas of a newer version", () => {
		expect(obsoletePrereleaseTags(tags, "0.19.2")).toEqual(["v0.19.2-beta.3"]);
	});

	it("compares numbers, not text", () => {
		expect(obsoletePrereleaseTags(["v0.9.0-beta.1", "v0.10.0-beta.1"], "0.9.5")).toEqual([
			"v0.9.0-beta.1",
		]);
	});
});

describe("getNextVersion with pre-release tags", () => {
	let dir = "";
	const git = (...args: Array<string>) =>
		execFileSync(
			"git",
			[
				"-c",
				"user.name=test",
				"-c",
				"user.email=test@example.com",
				"-c",
				"commit.gpgsign=false",
				...args,
			],
			{ cwd: dir, encoding: "utf8" },
		);

	beforeAll(() => {
		dir = mkdtempSync(join(tmpdir(), "next-version-"));
		git("init", "--quiet", "--initial-branch=main");
		git("commit", "--quiet", "--allow-empty", "-m", "chore: start");
		git("tag", "v1.0.0");
		git("commit", "--quiet", "--allow-empty", "-m", "feat: add a thing");
		git("tag", "v1.1.0-beta.1");
	});

	afterAll(() => {
		rmSync(dir, { recursive: true, force: true });
	});

	it("takes the last stable tag as the current version, not a beta one", async () => {
		await expect(getNextVersion(dir)).resolves.toEqual({
			current: "1.0.0",
			next: "1.1.0",
			from: "v1.0.0",
		});
	});
});

/**
 * Names and cleans up the pre-releases of `deploy-beta.yml`.
 *
 * Every push to `main` that reaches beta.wolfstar.rocks gets a GitHub
 * pre-release tagged `v<next>-<stage>.<n>`, where `<next>` is the version the next
 * release PR will ship (`scripts/next-version.ts`), `<stage>` is `beta`, or `rc`
 * (release candidate) while the repository variable `PRERELEASE_STAGE` says so, and
 * `<n>` counts up from 1 for that version and stage. Once the stable `v<next>` is out, the pre-releases of it
 * (and of any older version) are obsolete and `release-tag.yml` deletes them.
 *
 * Zero external dependencies, like `next-version.ts`.
 *
 * ```sh
 * node scripts/prerelease.ts next [beta|rc]  # v0.20.0-beta.3, or nothing when main has no commit past the last release
 * node scripts/prerelease.ts obsolete 0.20.0 # one tag per line: every beta and rc tag of 0.20.0 or older
 * ```
 */

import { execFileSync } from "node:child_process";
import { getNextVersion } from "./next-version.ts";

export type PrereleaseStage = "beta" | "rc";

const PRERELEASE_TAG = /^v(\d+)\.(\d+)\.(\d+)-(beta|rc)\.(\d+)$/;

type Triple = [number, number, number];

function compareVersions(a: Triple, b: Triple): number {
	return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function parseVersion(version: string): Triple | undefined {
	const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version);
	return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : undefined;
}

/** The tag of the next pre-release of `version` (`0.20.0` → `v0.20.0-beta.1`, then `.2`, …). */
export function nextPrereleaseTag(
	version: string,
	existingTags: ReadonlyArray<string>,
	stage: PrereleaseStage = "beta",
): string {
	const wanted = parseVersion(version);
	if (!wanted) {
		throw new Error(`Not a version: ${version}`);
	}

	let last = 0;
	for (const tag of existingTags) {
		const match = PRERELEASE_TAG.exec(tag);
		if (!match) {
			continue;
		}
		const base: Triple = [Number(match[1]), Number(match[2]), Number(match[3])];
		if (match[4] === stage && compareVersions(base, wanted) === 0) {
			last = Math.max(last, Number(match[5]));
		}
	}
	return `v${wanted.join(".")}-${stage}.${last + 1}`;
}

/** The beta and rc tags that a stable release of `version` makes obsolete: those of `version` and of any older one. */
export function obsoletePrereleaseTags(
	existingTags: ReadonlyArray<string>,
	version: string,
): Array<string> {
	const released = parseVersion(version);
	if (!released) {
		throw new Error(`Not a version: ${version}`);
	}

	return existingTags.filter((tag) => {
		const match = PRERELEASE_TAG.exec(tag);
		if (!match) {
			return false;
		}
		const base: Triple = [Number(match[1]), Number(match[2]), Number(match[3])];
		return compareVersions(base, released) <= 0;
	});
}

function listPrereleaseTags(): Array<string> {
	const out = execFileSync("git", ["tag", "--list", "v*-beta.*", "v*-rc.*"], {
		encoding: "utf8",
	}).trim();
	return out ? out.split("\n") : [];
}

// --- CLI entry point ---
const isCLI =
	process.argv[1] &&
	(process.argv[1].endsWith("/prerelease.ts") || process.argv[1].endsWith("/prerelease"));

if (isCLI) {
	const [command, argument] = process.argv.slice(2);
	const isStage = (value: string | undefined): value is PrereleaseStage =>
		value === "beta" || value === "rc";
	try {
		if (command === "next" && (argument === undefined || isStage(argument))) {
			const { current, next } = await getNextVersion();
			// HEAD is on the latest release: there is nothing to pre-release.
			if (next !== current) {
				console.log(nextPrereleaseTag(next, listPrereleaseTags(), argument ?? "beta"));
			}
		} else if (command === "obsolete" && argument) {
			const tags = obsoletePrereleaseTags(listPrereleaseTags(), argument.replace(/^v/, ""));
			if (tags.length > 0) {
				console.log(tags.join("\n"));
			}
		} else {
			console.error("Usage: prerelease.ts next [beta|rc] | prerelease.ts obsolete <version>");
			process.exit(2);
		}
	} catch (error) {
		console.error(error);
		process.exit(1);
	}
}

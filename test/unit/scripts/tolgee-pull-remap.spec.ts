import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = resolve(__dirname, "../../../scripts/tolgee-pull-remap.ts");
const SENTINEL = '{"sentinel":"kept"}\n';

let cwd: string;

function writeJson(path: string, content: string) {
	mkdirSync(join(path, ".."), { recursive: true });
	writeFileSync(path, content);
}

function stagePull(tag: string, namespaces: string[]) {
	for (const ns of namespaces) {
		writeJson(join(cwd, "i18n/.tolgee-pull", tag, `${ns}.json`), '{"key":"translated"}');
	}
}

function runRemap(): { status: number; stderr: string } {
	try {
		execFileSync("node", [SCRIPT], { cwd, stdio: "pipe" });
		return { status: 0, stderr: "" };
	} catch (error) {
		const failure = error as { status: number; stderr: Buffer };
		return { status: failure.status, stderr: failure.stderr.toString() };
	}
}

describe("tolgee-pull-remap", () => {
	beforeEach(() => {
		cwd = mkdtempSync(join(tmpdir(), "tolgee-remap-"));
		writeJson(join(cwd, "i18n/locales/en/errors.json"), SENTINEL);
		writeJson(join(cwd, "i18n/locales/en/common.json"), SENTINEL);
		writeJson(join(cwd, "i18n/locales/it-IT/errors.json"), SENTINEL);
		writeJson(join(cwd, "i18n/locales/it-IT/common.json"), SENTINEL);
	});

	afterEach(() => {
		rmSync(cwd, { recursive: true, force: true });
	});

	it("remaps pulled namespaces and leaves unpushed ones untouched", () => {
		stagePull("it", ["common", "auth", "dashboard", "guilds", "profile", "components"]);

		const result = runRemap();

		expect(result.status).toBe(0);
		expect(readFileSync(join(cwd, "i18n/locales/it-IT/errors.json"), "utf8")).toBe(SENTINEL);
		expect(readFileSync(join(cwd, "i18n/locales/it-IT/common.json"), "utf8")).toContain(
			"translated",
		);
	});

	it("never overwrites the source locale or its en-US mirror", () => {
		writeJson(join(cwd, "i18n/locales/en-US/common.json"), SENTINEL);
		const namespaces = ["common", "auth", "dashboard", "guilds", "profile", "components"];
		stagePull("en", namespaces);
		stagePull("it", namespaces);

		const result = runRemap();

		expect(result.status).toBe(0);
		expect(readFileSync(join(cwd, "i18n/locales/en/common.json"), "utf8")).toBe(SENTINEL);
		expect(readFileSync(join(cwd, "i18n/locales/en-US/common.json"), "utf8")).toBe(SENTINEL);
		expect(existsSync(join(cwd, "i18n/locales/en/auth.json"))).toBe(false);
		expect(readFileSync(join(cwd, "i18n/locales/it-IT/common.json"), "utf8")).toContain(
			"translated",
		);
	});

	describe("merging onto the repository's copy", () => {
		const namespaces = ["common", "auth", "dashboard", "guilds", "profile", "components"];

		function stageLocale(tag: string, localDir: string, pulled: object, local: object) {
			stagePull(tag, namespaces);
			writeJson(join(cwd, "i18n/.tolgee-pull", tag, "common.json"), JSON.stringify(pulled));
			writeJson(join(cwd, "i18n/locales", localDir, "common.json"), JSON.stringify(local));
		}

		function readLocale(localDir: string): unknown {
			return JSON.parse(
				readFileSync(join(cwd, "i18n/locales", localDir, "common.json"), "utf8"),
			);
		}

		const english = {
			common: { system: "System", title: "Title" },
			feedback: { email: "your@email.com" },
		};

		it("keeps translations Tolgee has none for and writes a plain @", () => {
			stageLocale(
				"en",
				"en",
				{ ...english, feedback: { email: "your{'@'}email.com" } },
				english,
			);
			stageLocale(
				"it",
				"it-IT",
				{
					common: { system: null, title: "Titolo" },
					feedback: { email: "tua{'@'}email.com" },
				},
				{ common: { system: "Sistema", title: "" }, feedback: { email: "" } },
			);

			expect(runRemap().status).toBe(0);

			expect(readLocale("it-IT")).toEqual({
				$schema: "../../schemas/common.schema.json",
				common: { system: "Sistema", title: "Titolo" },
				feedback: { email: "tua@email.com" },
			});
		});

		it("ignores translations of an older English source and English copies", () => {
			stageLocale(
				"en",
				"en",
				{ common: { system: "System", title: "Old title" }, feedback: english.feedback },
				english,
			);
			stageLocale(
				"it",
				"it-IT",
				{
					common: { system: "System", title: "Vecchio titolo" },
					feedback: { email: "tua@email.com" },
				},
				{ common: { system: "Sistema", title: "Titolo" }, feedback: { email: "" } },
			);

			expect(runRemap().status).toBe(0);

			expect(readLocale("it-IT")).toEqual({
				$schema: "../../schemas/common.schema.json",
				common: { system: "Sistema", title: "Titolo" },
				feedback: { email: "tua@email.com" },
			});
		});
	});

	it("names the source export when it is malformed and another language is read first", () => {
		const namespaces = ["common", "auth", "dashboard", "guilds", "profile", "components"];
		writeJson(join(cwd, "i18n/locales/cs-CZ/common.json"), SENTINEL);
		stagePull("cs", namespaces);
		stagePull("en", namespaces);
		writeJson(join(cwd, "i18n/.tolgee-pull/en/auth.json"), "{ not json");

		const result = runRemap();

		expect(result.status).toBe(1);
		expect(result.stderr).toContain("Invalid or unreadable staging file: en/auth.json");
		expect(readFileSync(join(cwd, "i18n/locales/cs-CZ/common.json"), "utf8")).toBe(SENTINEL);
	});

	it("fails instead of overwriting a local locale file it cannot read", () => {
		const namespaces = ["common", "auth", "dashboard", "guilds", "profile", "components"];
		stagePull("en", namespaces);
		stagePull("it", namespaces);
		writeJson(join(cwd, "i18n/locales/it-IT/common.json"), "{ not json");

		const result = runRemap();

		expect(result.status).toBe(1);
		expect(result.stderr).toContain("it-IT/common.json");
		expect(readFileSync(join(cwd, "i18n/locales/it-IT/common.json"), "utf8")).toBe(
			"{ not json",
		);
	});

	it("fails and writes nothing when the source locale export is malformed", () => {
		const namespaces = ["common", "auth", "dashboard", "guilds", "profile", "components"];
		stagePull("en", namespaces);
		stagePull("it", namespaces);
		writeJson(join(cwd, "i18n/.tolgee-pull/en/auth.json"), "{ not json");

		const result = runRemap();

		expect(result.status).toBe(1);
		expect(result.stderr).toContain("en/auth.json");
		expect(readFileSync(join(cwd, "i18n/locales/it-IT/common.json"), "utf8")).toBe(SENTINEL);
		expect(existsSync(join(cwd, "i18n/.tolgee-pull/en/auth.json"))).toBe(true);
	});

	it("fails and writes nothing when an active namespace is missing from a language", () => {
		stagePull("en", ["common", "auth", "dashboard", "guilds", "profile", "components"]);
		stagePull("it", ["common", "auth", "dashboard", "guilds", "profile"]);

		const result = runRemap();

		expect(result.status).toBe(1);
		expect(result.stderr).toContain("it/components.json");
		expect(readFileSync(join(cwd, "i18n/locales/it-IT/common.json"), "utf8")).toBe(SENTINEL);
		expect(existsSync(join(cwd, "i18n/locales/it-IT/auth.json"))).toBe(false);
	});

	it("fails and writes nothing when a language was pulled with no namespaces", () => {
		mkdirSync(join(cwd, "i18n/.tolgee-pull/en"), { recursive: true });

		const result = runRemap();

		expect(result.status).toBe(1);
		expect(result.stderr).toContain("Incomplete Tolgee pull");
		expect(readFileSync(join(cwd, "i18n/locales/en/common.json"), "utf8")).toBe(SENTINEL);
	});
});

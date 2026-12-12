import { describe, expect, it } from "vitest";
import { selectPushFiles } from "../../../scripts/utils/tolgee-push-files";

const files = [
	{ source: "./i18n/locales/en/common.json", path: "./stage/en/common.json", language: "en" },
	{
		source: "./i18n/locales/it-IT/common.json",
		path: "./stage/it-IT/common.json",
		language: "it",
	},
	{
		source: "./i18n/locales/it-IT/guilds.json",
		path: "./stage/it-IT/guilds.json",
		language: "it",
	},
];

describe("selectPushFiles", () => {
	it("keeps every file when no language is requested", () => {
		expect(selectPushFiles(files, [])).toEqual(files);
	});

	it("keeps only the files of the requested languages", () => {
		expect(selectPushFiles(files, ["en"])).toEqual([files[0]]);
		expect(selectPushFiles(files, ["it"])).toEqual([files[1], files[2]]);
	});

	it("throws for a language that has no push file", () => {
		expect(() => selectPushFiles(files, ["en", "xx"])).toThrow("xx");
	});
});

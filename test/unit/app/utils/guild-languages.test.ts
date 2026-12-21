import { describe, expect, it } from "vitest";
import { guildLanguageOptions, mapLanguageKeysToNames } from "~/utils/guild-languages";

describe("mapLanguageKeysToNames", () => {
	it("names every tag the bot sends, in the language and in English", () => {
		expect(mapLanguageKeysToNames("it")).toStrictEqual(["Italiano", "Italian"]);
		expect(mapLanguageKeysToNames("es-419")).toStrictEqual([
			"Español latinoamericano",
			"Latin American Spanish",
		]);
		expect(mapLanguageKeysToNames("zh-TW")).toStrictEqual(["中文（台灣）", "Chinese (Taiwan)"]);
	});

	it("gives one name when the English one is the same", () => {
		expect(mapLanguageKeysToNames("en-US")).toStrictEqual(["American English"]);
	});

	it("shows a tag the runtime cannot read as the tag", () => {
		expect(mapLanguageKeysToNames("unknown-key")).toStrictEqual(["unknown-key"]);
	});
});

describe("guildLanguageOptions", () => {
	it("adds the server's language first when the bot does not offer it", () => {
		const options = guildLanguageOptions(["en-US", "it"], "ja");

		expect(options.map((option) => option.value)).toStrictEqual(["ja", "en-US", "it"]);
		expect(options[0]).toStrictEqual({
			flag: "/flags/ja.svg",
			label: "Japanese",
			note: "日本語 · ja",
			value: "ja",
		});
	});

	it("keeps the list as it is when the bot offers the server's language", () => {
		expect(
			guildLanguageOptions(["en-US", "it"], "it").map((option) => option.value),
		).toStrictEqual(["en-US", "it"]);
		expect(guildLanguageOptions(["en-US"], null).map((option) => option.value)).toStrictEqual([
			"en-US",
		]);
	});
});

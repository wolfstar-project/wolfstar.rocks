import type { ProjectLanguage } from "../../../scripts/utils/tolgee-language-renames";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import {
	LANGUAGE_RENAMES,
	planLanguageRenames,
} from "../../../scripts/utils/tolgee-language-renames";

const load = createRequire(import.meta.url);

function language(id: number, tag: string): ProjectLanguage {
	return { id, tag, name: tag, originalName: tag, flagEmoji: null };
}

describe("planLanguageRenames", () => {
	it("renames every short tag the project has", () => {
		const plan = planLanguageRenames([
			language(1, "en"),
			language(2, "it"),
			language(3, "es-419"),
		]);

		expect(plan.rename.map(({ language: { tag }, to }) => `${tag} → ${to}`)).toEqual([
			"en → en-US",
			"it → it-IT",
		]);
		expect(plan.conflicts).toEqual([]);
	});

	it("does nothing once the project has the new tags", () => {
		const plan = planLanguageRenames([language(1, "en-US"), language(2, "it-IT")]);

		expect(plan.rename).toEqual([]);
		expect(plan.done).toEqual(["en-US", "it-IT"]);
	});

	it("reports a tag present under both names instead of renaming onto it", () => {
		const plan = planLanguageRenames([language(1, "it"), language(2, "it-IT")]);

		expect(plan.rename).toEqual([]);
		expect(plan.conflicts).toEqual(["it → it-IT"]);
	});

	it("lists the old tags the project has none of", () => {
		const plan = planLanguageRenames([language(1, "en")], { en: "en-US", fr: "fr-FR" });

		expect(plan.missing).toEqual(["fr → fr-FR"]);
	});

	it("targets the locale codes of .tolgeerc.cjs", () => {
		const config = load("../../../.tolgeerc.cjs") as { tolgeeToLocal: Record<string, string> };

		for (const tag of Object.values(LANGUAGE_RENAMES)) {
			expect(config.tolgeeToLocal[tag]).toBeTypeOf("string");
		}
	});
});

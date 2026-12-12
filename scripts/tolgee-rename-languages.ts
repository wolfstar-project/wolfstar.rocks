import type { ProjectLanguage } from "./utils/tolgee-language-renames.ts";
/**
 * Rename the language tags of the Tolgee project to the app's locale codes, in place.
 *
 * The project still has short tags (`en`, `es`, `it`, `cs`…) where `.tolgeerc.cjs` now expects
 * `en-US`, `es-ES`, `it-IT`, `cs-CZ`…. Renaming a tag keeps the language, its translations and
 * the base-language flag; nothing is deleted. A dry run is the default: it lists what would change.
 *
 * Run it right before merging the config that expects the new tags, and not near 02:00 UTC
 * (the nightly `tolgee-sync`): between the rename and that merge a pull or a push finds no
 * language for the old tags.
 *
 * Usage:
 *   TOLGEE_API_KEY=… node scripts/tolgee-rename-languages.ts           # dry run
 *   TOLGEE_API_KEY=… node scripts/tolgee-rename-languages.ts --apply   # write
 *
 * The key is a personal access token, or a project API key with the `languages.edit` scope.
 * Running it again after a rename does nothing.
 */
/* oxlint-disable no-console */
/* oxlint-disable no-underscore-dangle -- Tolgee HAL responses use `_embedded` */
import { createRequire } from "node:module";
import { planLanguageRenames } from "./utils/tolgee-language-renames.ts";

const require = createRequire(import.meta.url);
const config = require("../.tolgeerc.cjs") as { projectId: number };

const API = (process.env.TOLGEE_API_URL || "https://app.tolgee.io").replace(/\/$/, "");
const apply = process.argv.includes("--apply");
const apiKey = process.env.TOLGEE_API_KEY;
if (!apiKey) {
	console.error("Set TOLGEE_API_KEY (a personal access token or a project API key).");
	process.exit(1);
}

async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
	const headers = new Headers({ "X-API-Key": apiKey as string });
	if (init.body) {
		headers.set("Content-Type", "application/json");
	}
	const response = await fetch(`${API}${path}`, {
		method: init.method ?? "GET",
		headers,
		body: init.body ? JSON.stringify(init.body) : undefined,
	});
	const text = await response.text();
	if (!response.ok) {
		throw new Error(
			`${init.method ?? "GET"} ${path} → ${response.status}: ${text.slice(0, 300)}`,
		);
	}
	return (text ? JSON.parse(text) : null) as T;
}

interface LanguagesPage {
	_embedded?: { languages?: Array<ProjectLanguage & { base?: boolean }> };
}

async function listLanguages() {
	const page = await api<LanguagesPage>(`/v2/projects/${config.projectId}/languages?size=100`);
	return page._embedded?.languages ?? [];
}

const before = await listLanguages();
const plan = planLanguageRenames(before);

console.log(`Project ${config.projectId}: ${before.length} languages`);
for (const { language, to } of plan.rename) {
	console.log(`  ${apply ? "rename" : "would rename"}  ${language.tag} → ${to}`);
}
if (plan.done.length > 0) {
	console.log(`  already renamed: ${plan.done.join(", ")}`);
}
if (plan.missing.length > 0) {
	console.log(`  not on the project: ${plan.missing.join(", ")}`);
}
if (plan.conflicts.length > 0) {
	console.error(`  both tags exist, nothing renamed: ${plan.conflicts.join(", ")}`);
	process.exit(1);
}

if (!apply) {
	console.log(
		plan.rename.length > 0 ? "Dry run. Run again with --apply to write." : "Nothing to rename.",
	);
	process.exit(0);
}

for (const { language, to } of plan.rename) {
	await api(`/v2/projects/${config.projectId}/languages/${language.id}`, {
		method: "PUT",
		body: {
			name: language.name,
			originalName: language.originalName,
			flagEmoji: language.flagEmoji ?? undefined,
			tag: to,
		},
	});
}

const after = await listLanguages();
const base = after.find((language) => language.base);
console.log(
	`Done. Tags now: ${after
		.map((language) => language.tag)
		.toSorted()
		.join(", ")}`,
);
console.log(`Base language: ${base?.tag ?? "(none)"}`);

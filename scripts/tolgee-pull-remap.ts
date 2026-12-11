/**
 * Remap Tolgee pull output (short language tags) into Nuxt locale directories.
 *
 * Reads i18n/.tolgee-pull/{tag}/{namespace}.json → i18n/locales/{nuxtLocale}/{namespace}.json
 *
 * The source locale (`en`, and its `en-US` mirror) is push-only: the repository
 * is its source of truth and the platform copy lags behind until the next push,
 * so a pull never writes it. Run `scripts/compare-translations.ts --fix` after
 * this script to reshape every other locale onto the source key set.
 *
 * Every other locale is merged onto the repository's copy, not written over it:
 * `scripts/utils/tolgee-merge.ts` keeps the repository's value when the pulled
 * one is blank, answers a stale English source, drops or renames a placeholder,
 * is an English copy, or brings in a word GLOSSARY.md bans, and it replaces
 * vue-i18n literal escapes (`{'@'}`) that Nuxt I18n Micro renders verbatim.
 */
import {
	existsSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { REFERENCE_LOCALE } from "./utils/i18n-locale-files.ts";
import {
	normalizeTolgeeDictionary,
	withLocaleSchemaPointer,
	type TolgeeDictionary,
} from "./utils/tolgee-dictionary.ts";
import { mergePulledDictionary, summarizeKept, type KeptValue } from "./utils/tolgee-merge.ts";
import { planPullNamespaces } from "./utils/tolgee-namespaces.ts";

const require = createRequire(import.meta.url);
const config = require("../.tolgeerc.cjs") as {
	tolgeeToLocal: Record<string, string>;
	namespaces: string[];
	unpushedNamespaces: string[];
	pull: { path: string };
};

const pullRoot = join(process.cwd(), config.pull.path.replace(/^\.\//, ""));
const localesRoot = join(process.cwd(), "i18n/locales");

if (!existsSync(pullRoot)) {
	console.error(`Missing pull directory: ${pullRoot}`);
	console.error("Run `pnpm exec tolgee pull` first.");
	process.exit(1);
}

for (const tag of readdirSync(pullRoot)) {
	if (!config.tolgeeToLocal[tag]) console.warn(`Skipping unmapped Tolgee language tag: ${tag}`);
}

// Pulls may legitimately contain a subset of the configured languages
// (e.g. `tolgee pull --languages en es it`), so remap only the mapped
// language directories actually present in staging. Absent configured
// languages are reported but do not fail the pull.
const mappedTags = readdirSync(pullRoot).filter((tag) => Boolean(config.tolgeeToLocal[tag]));
if (mappedTags.length === 0) {
	console.error(`No mapped Tolgee language directories found in ${pullRoot}`);
	process.exit(1);
}
const absentTags = Object.keys(config.tolgeeToLocal).filter((tag) => !mappedTags.includes(tag));
if (absentTags.length > 0) {
	console.warn(
		`Configured languages absent from this pull (left untouched): ${absentTags.join(", ")}`,
	);
}

// Namespaces listed in `unpushedNamespaces` (e.g. `errors`/`marketing` while the
// Tolgee plan's key cap blocks the push) are skipped when no language carries
// them, keeping their local files. Any other absence still fails the pull.
const {
	active: namespaces,
	skipped,
	missing,
} = planPullNamespaces({
	namespaces: config.namespaces,
	unpushedNamespaces: config.unpushedNamespaces,
	tags: mappedTags,
	hasPulledFile: (tag, ns) => existsSync(join(pullRoot, tag, `${ns}.json`)),
});
if (skipped.length > 0) {
	console.warn(
		`Unpushed namespaces absent from this pull (left untouched): ${skipped.join(", ")}`,
	);
}
if (namespaces.length === 0) {
	console.error(`No configured namespaces found in ${pullRoot}`);
	process.exit(1);
}

// Validate each present language is complete before touching i18n/locales/,
// so a partial export cannot silently leave some namespaces stale while
// updating others.
if (missing.length > 0) {
	console.error("Incomplete Tolgee pull; missing namespace files:");
	for (const file of missing) console.error(`  - ${file}`);
	console.error(`Staging directory preserved for inspection: ${pullRoot}`);
	process.exit(1);
}

// Build and validate the full replacement tree in memory before touching
// i18n/locales/, so an unreadable or invalid staging file cannot leave the
// live locale tree partially updated.
const mirrors: Record<string, string> = { en: "en-US", es: "es-ES" };
const writes: { dest: string; content: Buffer }[] = [];
const keptByLocale = new Map<string, KeptValue[]>();
const unescapedPaths: string[] = [];

/** A locale file already in the repository, or `undefined` when it is absent. */
function readLocalDictionary(locale: string, ns: string): TolgeeDictionary | undefined {
	const path = join(localesRoot, locale, `${ns}.json`);
	if (!existsSync(path)) return undefined;
	try {
		return normalizeTolgeeDictionary(JSON.parse(readFileSync(path, "utf8")));
	} catch (error) {
		// Merging without the repository's copy would write the pulled file over it
		// unchecked, so an unreadable local file stops the pull instead.
		console.error(`Invalid or unreadable local locale file: ${locale}/${ns}.json`);
		console.error(String(error));
		console.error(`Staging directory preserved for inspection: ${pullRoot}`);
		process.exit(1);
	}
}

function readPulledDictionary(tag: string, ns: string): TolgeeDictionary {
	try {
		const source = readFileSync(join(pullRoot, tag, `${ns}.json`), "utf8");
		return normalizeTolgeeDictionary(JSON.parse(source));
	} catch (error) {
		console.error(`Invalid or unreadable staging file: ${tag}/${ns}.json`);
		console.error(String(error));
		console.error(`Staging directory preserved for inspection: ${pullRoot}`);
		process.exit(1);
	}
}

// The platform's English text per namespace. A translation answers that text, so
// it only lands when the platform's English is the repository's English.
const sourceTag = Object.keys(config.tolgeeToLocal).find(
	(tag) => config.tolgeeToLocal[tag] === REFERENCE_LOCALE,
);

for (const tag of mappedTags) {
	const localDir = config.tolgeeToLocal[tag];
	if (!localDir) continue;
	for (const ns of namespaces) {
		const dictionary = readPulledDictionary(tag, ns);
		// The source locale is parsed and validated like the others, but never
		// written: overwriting it with the platform's older copy reverts new keys.
		if (localDir === REFERENCE_LOCALE) continue;
		const merged = mergePulledDictionary({
			locale: localDir,
			pulled: dictionary,
			local: readLocalDictionary(localDir, ns),
			reference: readLocalDictionary(REFERENCE_LOCALE, ns),
			pulledReference:
				sourceTag && mappedTags.includes(sourceTag)
					? readPulledDictionary(sourceTag, ns)
					: undefined,
		});
		keptByLocale.set(localDir, [...(keptByLocale.get(localDir) ?? []), ...merged.kept]);
		unescapedPaths.push(...merged.unescaped.map((path) => `${localDir}/${ns}:${path}`));
		// `$schema` is local editor tooling metadata: restore the
		// repository's own pointer instead of trusting whatever the
		// platform returns (a stale pushed key, or nothing at all).
		const document = withLocaleSchemaPointer(merged.dictionary, ns);
		const content = Buffer.from(`${JSON.stringify(document, null, "\t")}\n`);
		writes.push({ dest: join(localesRoot, localDir, `${ns}.json`), content });
		// Keep en-US / es-ES mirrors in sync with base dirs when present.
		const mirrorDir = mirrors[localDir];
		if (mirrorDir && existsSync(join(localesRoot, mirrorDir))) {
			writes.push({ dest: join(localesRoot, mirrorDir, `${ns}.json`), content });
		}
	}
}

// Stage new content next to each destination first: staging is the only phase
// that writes data, so a persistent filesystem failure (full disk, unwritable
// tree) aborts before any live locale file is touched. Promotion and rollback
// are then rename-only metadata operations, which cannot re-fail from the same
// data-write condition, so a failed promotion cannot strand mixed content.
const NEW_SUFFIX = ".tolgee-new";
const BACKUP_SUFFIX = ".tolgee-backup";

function tryRmSync(path: string): void {
	try {
		rmSync(path, { force: true });
	} catch {
		// Best-effort cleanup; leftover temp files are harmless.
	}
}

try {
	for (const { dest, content } of writes) {
		mkdirSync(dirname(dest), { recursive: true });
		writeFileSync(dest + NEW_SUFFIX, content);
	}
} catch (error) {
	for (const { dest } of writes) tryRmSync(dest + NEW_SUFFIX);
	console.error("Failed to stage pulled locales; live locale files were not touched.");
	console.error(String(error));
	console.error(`Staging directory preserved for inspection: ${pullRoot}`);
	process.exit(1);
}

// Promote via rename; if any rename fails, rename every backup back so the
// live locales never stay in a mixed state.
const backups = new Map<string, string | null>();
try {
	for (const { dest } of writes) {
		if (!backups.has(dest)) {
			if (existsSync(dest)) {
				renameSync(dest, dest + BACKUP_SUFFIX);
				backups.set(dest, dest + BACKUP_SUFFIX);
			} else {
				backups.set(dest, null);
			}
		}
		renameSync(dest + NEW_SUFFIX, dest);
	}
} catch (error) {
	const unrestored: string[] = [];
	for (const [dest, backup] of backups) {
		try {
			if (backup === null) rmSync(dest, { force: true });
			else renameSync(backup, dest);
		} catch {
			unrestored.push(backup === null ? dest : `${dest} (backup preserved at ${backup})`);
		}
	}
	for (const { dest } of writes) tryRmSync(dest + NEW_SUFFIX);
	if (unrestored.length > 0) {
		console.error("Rollback failed for the following files; restore them manually:");
		for (const entry of unrestored) console.error(`  - ${entry}`);
	}
	console.error("Failed to promote pulled locales; previously promoted files were rolled back.");
	console.error(String(error));
	console.error(`Staging directory preserved for inspection: ${pullRoot}`);
	process.exit(1);
}
for (const backup of backups.values()) {
	if (backup !== null) tryRmSync(backup);
}

rmSync(pullRoot, { recursive: true, force: true });
for (const [locale, kept] of keptByLocale) {
	if (kept.length === 0) continue;
	console.warn(`${locale}: kept ${kept.length} repository value(s) over the pulled ones`);
	for (const line of summarizeKept(kept)) console.warn(`  ${line}`);
}
if (unescapedPaths.length > 0) {
	console.warn(
		`Replaced vue-i18n literal escapes in ${unescapedPaths.length} value(s) (fix them on Tolgee too): ${unescapedPaths.slice(0, 5).join(", ")}`,
	);
}
console.log(
	`Remapped ${writes.length} locale files into i18n/locales/ (source locale ${REFERENCE_LOCALE} left untouched)`,
);

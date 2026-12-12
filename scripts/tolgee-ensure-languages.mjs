/**
 * Ensure Tolgee project languages exist for every tag in `.tolgeerc.cjs` LOCALE_MAP.
 *
 * Uses the same CLI login store as `tolgee` (`~/.config/tolgee/authentication.json`)
 * or `TOLGEE_API_KEY` when set. Creates only missing tags (idempotent).
 *
 * Usage: node scripts/tolgee-ensure-languages.mjs
 */
/* oxlint-disable no-console */
/* oxlint-disable no-underscore-dangle -- Tolgee HAL responses use `_embedded` */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const config = require("../.tolgeerc.cjs");

const API = (process.env.TOLGEE_API_URL || "https://app.tolgee.io").replace(/\/$/, "");
const PROJECT_ID = Number(config.projectId);

/** Display metadata for tags we push (matches Wolfstar / Tolgee defaults). */
const LANGUAGE_META = {
	"en-US": { name: "English", originalName: "English", flagEmoji: "🇺🇸" },
	"en-GB": {
		name: "English (United Kingdom)",
		originalName: "English (United Kingdom)",
		flagEmoji: "🇬🇧",
	},
	"es-ES": { name: "Spanish", originalName: "español", flagEmoji: "🇪🇸" },
	"es-419": {
		name: "Spanish (Latin America)",
		originalName: "español (Latinoamérica)",
		flagEmoji: "🇲🇽",
	},
	"cs-CZ": { name: "Czech", originalName: "čeština", flagEmoji: "🇨🇿" },
	"da-DK": { name: "Danish", originalName: "dansk", flagEmoji: "🇩🇰" },
	"de-DE": { name: "German", originalName: "Deutsch", flagEmoji: "🇩🇪" },
	"el-GR": { name: "Greek", originalName: "Ελληνικά", flagEmoji: "🇬🇷" },
	"fi-FI": { name: "Finnish", originalName: "suomi", flagEmoji: "🇫🇮" },
	"fr-FR": { name: "French", originalName: "français", flagEmoji: "🇫🇷" },
	"hi-IN": { name: "Hindi", originalName: "हिन्दी", flagEmoji: "🇮🇳" },
	"hr-HR": { name: "Croatian", originalName: "hrvatski", flagEmoji: "🇭🇷" },
	"hu-HU": { name: "Hungarian", originalName: "magyar", flagEmoji: "🇭🇺" },
	"id-ID": { name: "Indonesian", originalName: "Indonesia", flagEmoji: "🇮🇩" },
	"it-IT": { name: "Italian", originalName: "italiano", flagEmoji: "🇮🇹" },
	"ko-KR": { name: "Korean", originalName: "한국어", flagEmoji: "🇰🇷" },
	"lt-LT": { name: "Lithuanian", originalName: "lietuvių", flagEmoji: "🇱🇹" },
	"nl-NL": { name: "Dutch", originalName: "Nederlands", flagEmoji: "🇳🇱" },
	"pt-PT": { name: "Portuguese", originalName: "português", flagEmoji: "🇵🇹" },
	"ro-RO": { name: "Romanian", originalName: "română", flagEmoji: "🇷🇴" },
	"ru-RU": { name: "Russian", originalName: "русский", flagEmoji: "🇷🇺" },
	"tr-TR": { name: "Turkish", originalName: "Türkçe", flagEmoji: "🇹🇷" },
	"uk-UA": { name: "Ukrainian", originalName: "українська", flagEmoji: "🇺🇦" },
};

function resolveApiKey() {
	if (process.env.TOLGEE_API_KEY) return process.env.TOLGEE_API_KEY;
	const authPath = join(homedir(), ".config/tolgee/authentication.json");
	const auth = JSON.parse(readFileSync(authPath, "utf8"));
	const host = new URL(API).host;
	const entry = auth[host] || auth["app.tolgee.io"];
	const key = entry?.user?.token || entry?.projects?.[String(PROJECT_ID)]?.token;
	if (!key) {
		throw new Error(
			`No Tolgee API key found. Set TOLGEE_API_KEY or run \`pnpm exec tolgee login\`.`,
		);
	}
	return key;
}

async function api(path, { method = "GET", body, apiKey } = {}) {
	const res = await fetch(`${API}${path}`, {
		method,
		headers: {
			"X-API-Key": apiKey,
			...(body ? { "Content-Type": "application/json" } : {}),
		},
		...(body ? { body: JSON.stringify(body) } : {}),
	});
	const text = await res.text();
	let json;
	try {
		json = text ? JSON.parse(text) : null;
	} catch {
		json = { raw: text };
	}
	if (!res.ok) {
		const err = new Error(`${method} ${path} → ${res.status}: ${text.slice(0, 300)}`);
		err.status = res.status;
		err.body = json;
		throw err;
	}
	return json;
}

const neededTags = [...new Set(config.push.files.map((f) => f.language))].toSorted();
const apiKey = resolveApiKey();

const project = await api(`/v2/projects/${PROJECT_ID}`, { apiKey });
console.log(`Project ${PROJECT_ID} (${project.name})`);

const listed = await api(`/v2/projects/${PROJECT_ID}/languages?size=100`, { apiKey });
const existing = new Set((listed._embedded?.languages || []).map((l) => l.tag));
console.log(`Existing: ${[...existing].toSorted().join(", ") || "(none)"}`);

let created = 0;
let skipped = 0;
for (const tag of neededTags) {
	if (existing.has(tag)) {
		skipped++;
		continue;
	}
	const meta = LANGUAGE_META[tag] || {
		name: tag,
		originalName: tag,
		flagEmoji: "🏳️",
	};
	if (tag === "en-US") {
		console.warn(`Base language "en-US" missing — create it in the Tolgee UI first.`);
		continue;
	}
	await api(`/v2/projects/${PROJECT_ID}/languages`, {
		method: "POST",
		apiKey,
		body: { tag, ...meta },
	});
	created++;
	console.log(`Created ${tag}`);
}

const after = await api(`/v2/projects/${PROJECT_ID}/languages?size=100`, { apiKey });
const tags = (after._embedded?.languages || []).map((l) => l.tag).toSorted();
const missing = neededTags.filter((t) => !tags.includes(t));
console.log(`Done. created=${created} alreadyPresent=${skipped}`);
console.log(`Languages: ${tags.join(", ")}`);
if (missing.length) {
	console.error(`Still missing: ${missing.join(", ")}`);
	process.exit(1);
}

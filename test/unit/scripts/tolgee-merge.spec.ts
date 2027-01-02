import { describe, expect, it } from "vitest";
import {
	mergePulledDictionary,
	summarizeKept,
	unescapeLiterals,
} from "../../../scripts/utils/tolgee-merge";

const reference = {
	auth: {
		go_to_sign_in: "Go to sign in",
		server_required: "Server ID is required.",
		expired: "Timed out {time}",
	},
	common: {
		system: "System",
		dash: "—",
		security: "Your login security lives on Discord.",
		captcha: "Captcha",
		status: "Current status:",
		online: "{count} Online",
	},
	feedback: { email_placeholder: "your@email.com" },
};

function merge(
	locale: string,
	pulled: Record<string, unknown>,
	local: Record<string, unknown> = {},
	pulledReference?: Record<string, unknown>,
) {
	return mergePulledDictionary({
		locale,
		pulled: pulled as never,
		local: local as never,
		reference,
		pulledReference: pulledReference as never,
	});
}

describe("unescapeLiterals", () => {
	it("replaces the vue-i18n literal escapes Nuxt I18n Micro renders verbatim", () => {
		expect(unescapeLiterals("your{'@'}email.com")).toBe("your@email.com");
		expect(unescapeLiterals("a{'|'}b")).toBe("a|b");
	});

	it("leaves interpolation alone", () => {
		expect(unescapeLiterals("Timed out {time}")).toBe("Timed out {time}");
	});
});

describe("mergePulledDictionary", () => {
	it("takes a pulled translation that passes every check", () => {
		const { dictionary, kept } = merge(
			"it-IT",
			{ auth: { go_to_sign_in: "Vai all'accesso" } },
			{ auth: { go_to_sign_in: "" } },
		);
		expect(dictionary).toEqual({ auth: { go_to_sign_in: "Vai all'accesso" } });
		expect(kept).toEqual([]);
	});

	it("writes a plain @ when Tolgee still holds the escape", () => {
		const { dictionary, unescaped, kept } = merge(
			"es",
			{ feedback: { email_placeholder: "tu{'@'}correo.com" } },
			{ feedback: { email_placeholder: "tu@correo.com" } },
		);
		expect(dictionary.feedback).toEqual({ email_placeholder: "tu@correo.com" });
		expect(unescaped).toEqual(["feedback.email_placeholder"]);
		expect(kept).toEqual([]);
	});

	it("reports an escape it replaced", () => {
		const { dictionary, unescaped } = merge(
			"es",
			{ feedback: { email_placeholder: "tu{'@'}correo.es" } },
			{ feedback: { email_placeholder: "tu@correo.com" } },
		);
		expect(dictionary.feedback).toEqual({ email_placeholder: "tu@correo.es" });
		expect(unescaped).toEqual(["feedback.email_placeholder"]);
	});

	it("keeps a translation Tolgee has none for", () => {
		const { dictionary, kept } = merge(
			"it-IT",
			{ common: { system: "" } },
			{ common: { system: "Sistema" } },
		);
		expect(dictionary.common).toEqual({ system: "Sistema" });
		expect(kept).toEqual([
			{ path: "common.system", reason: "blank", pulled: "", kept: "Sistema" },
		]);
	});

	it("keeps repository keys the export does not carry", () => {
		const { dictionary } = merge(
			"it-IT",
			{ common: { system: "Sistema" } },
			{ common: { dash: "—", system: "" }, nuxtSiteConfig: { name: "WolfStar" } },
		);
		expect(dictionary).toEqual({
			common: { system: "Sistema", dash: "—" },
			nuxtSiteConfig: { name: "WolfStar" },
		});
	});

	it("keeps the repository value over an English copy", () => {
		const { dictionary, kept } = merge(
			"it-IT",
			{ common: { system: "System" } },
			{ common: { system: "Sistema" } },
		);
		expect(dictionary.common).toEqual({ system: "Sistema" });
		expect(kept.map((entry) => entry.reason)).toEqual(["english-copy"]);
	});

	it("leaves an empty placeholder empty when Tolgee only has the English copy", () => {
		const { dictionary } = merge(
			"it-IT",
			{ common: { system: "System" } },
			{ common: { system: "" } },
		);
		expect(dictionary.common).toEqual({ system: "" });
	});

	it("keeps the repository value over an English copy in another letter case", () => {
		const { dictionary, kept } = merge(
			"it-IT",
			{ common: { status: "Current Status:", system: "SYSTEM" } },
			{ common: { status: "Stato attuale:", system: "Sistema" } },
		);
		expect(dictionary.common).toEqual({ status: "Stato attuale:", system: "Sistema" });
		expect(kept.map((entry) => entry.reason)).toEqual(["english-copy", "english-copy"]);
	});

	it("leaves an empty placeholder empty when Tolgee has an English sentence in another letter case", () => {
		const { dictionary } = merge(
			"it-IT",
			{ common: { status: "Current Status:" } },
			{ common: { status: "" } },
		);
		expect(dictionary.common).toEqual({ status: "" });
	});

	it("takes a loanword the locale writes in another letter case", () => {
		const { dictionary, kept } = merge(
			"it-IT",
			{ common: { captcha: "CAPTCHA", online: "{count} online" } },
			{ common: { captcha: "", online: "{count} Online" } },
		);
		expect(dictionary.common).toEqual({ captcha: "CAPTCHA", online: "{count} online" });
		expect(kept).toEqual([]);
	});

	it("allows a value equal to English in English-family locales and without letters", () => {
		expect(
			merge("en-GB", { common: { system: "System" } }, { common: { system: "" } }).dictionary,
		).toEqual({ common: { system: "System" } });
		expect(merge("it-IT", { common: { dash: "—" } }, {}).dictionary.common).toEqual({
			dash: "—",
		});
	});

	it("keeps the repository value when the placeholders differ", () => {
		const { dictionary, kept } = merge(
			"it-IT",
			{ auth: { expired: "Scaduto {minutes}" } },
			{ auth: { expired: "Sospeso {time}" } },
		);
		expect(dictionary.auth).toEqual({ expired: "Sospeso {time}" });
		expect(kept.map((entry) => entry.reason)).toEqual(["placeholders"]);
	});

	it.each([
		["en-GB", "Go to Login", "go_to_sign_in"],
		["en-GB", "Guild ID is required.", "server_required"],
		["es-419", "Ir al gremio", "go_to_sign_in"],
		["es-419", "Auth Guild", "go_to_sign_in"],
		["es-419", "Ve a login", "go_to_sign_in"],
	])("rejects a %s value that brings back a banned term: %s", (locale, pulled, key) => {
		const { dictionary, kept } = merge(
			locale,
			{ auth: { [key]: pulled } },
			{ auth: { [key]: "Kept" } },
		);
		expect((dictionary.auth as Record<string, string>)[key]).toBe("Kept");
		expect(kept.map((entry) => entry.reason)).toEqual(["banned-term"]);
	});

	it("allows a banned term the English source itself carries", () => {
		const { dictionary, kept } = merge(
			"en-GB",
			{ common: { security: "Your login security lives on Discord." } },
			{ common: { security: "" } },
		);
		expect(dictionary.common).toEqual({
			security: "Your login security lives on Discord.",
		});
		expect(kept).toEqual([]);
	});

	it("does not count an interpolated {guild} as the banned word", () => {
		const local = { auth: { expired: "" } };
		const referenceWithGuild = { auth: { expired: "Settings of {guild}" } };
		const { kept } = mergePulledDictionary({
			locale: "it-IT",
			pulled: { auth: { expired: "Impostazioni di {guild}" } },
			local,
			reference: referenceWithGuild,
		});
		expect(kept).toEqual([]);
	});

	it("rejects a translation of an older English source", () => {
		const { dictionary, kept } = merge(
			"en-GB",
			{ auth: { go_to_sign_in: "Head to sign in" } },
			{ auth: { go_to_sign_in: "Go to sign in" } },
			{ auth: { go_to_sign_in: "Go to Login" } },
		);
		expect(dictionary.auth).toEqual({ go_to_sign_in: "Go to sign in" });
		expect(kept.map((entry) => entry.reason)).toEqual(["stale-source"]);
	});

	it("takes a translation whose English source matches the repository's", () => {
		const { dictionary, kept } = merge(
			"en-GB",
			{ auth: { go_to_sign_in: "Head to sign in" } },
			{ auth: { go_to_sign_in: "" } },
			{ auth: { go_to_sign_in: "Go to sign in" } },
		);
		expect(dictionary.auth).toEqual({ go_to_sign_in: "Head to sign in" });
		expect(kept).toEqual([]);
	});

	it("compares the platform's English after its escapes are replaced", () => {
		const { dictionary, kept } = merge(
			"es",
			{ feedback: { email_placeholder: "tu{'@'}correo.es" } },
			{ feedback: { email_placeholder: "" } },
			{ feedback: { email_placeholder: "your{'@'}email.com" } },
		);
		expect(dictionary.feedback).toEqual({ email_placeholder: "tu@correo.es" });
		expect(kept).toEqual([]);
	});

	it("drops the $schema pointer from every input", () => {
		const { dictionary } = merge(
			"it-IT",
			{ $schema: "stale", common: { dash: "—" } },
			{ $schema: "local", common: { dash: "—" } },
		);
		expect(dictionary).toEqual({ common: { dash: "—" } });
	});

	it("accepts everything when there is no English source to compare with", () => {
		const { dictionary, kept } = mergePulledDictionary({
			locale: "it-IT",
			pulled: { anything: { goes: "Guild" } },
		});
		expect(dictionary).toEqual({ anything: { goes: "Guild" } });
		expect(kept).toEqual([]);
	});
});

describe("summarizeKept", () => {
	it("groups the kept values by reason with a few paths as examples", () => {
		const entry = (path: string, reason: "blank" | "english-copy") => ({
			path,
			reason,
			pulled: "",
			kept: "x",
		});
		expect(
			summarizeKept([
				entry("a", "blank"),
				entry("b", "blank"),
				entry("c", "blank"),
				entry("d", "blank"),
				entry("e", "english-copy"),
			]),
		).toEqual(["blank: 4 (a, b, c, …)", "english-copy: 1 (e)"]);
	});
});

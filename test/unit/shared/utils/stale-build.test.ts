import {
	LONG_ABSENCE_MS,
	STALE_RELOAD_COOLDOWN_MS,
	hasOpenEditor,
	hasUnsavedEdits,
	isChunkLoadError,
	isLongAbsence,
	isWithinReloadCooldown,
} from "#shared/utils/stale-build";
import { describe, expect, it } from "vitest";

describe("isLongAbsence", () => {
	const now = 1_000_000_000;

	it("is false for a tab that was never hidden", () => {
		expect(isLongAbsence(undefined, now)).toBe(false);
	});

	it("is false for a short switch to another window", () => {
		expect(isLongAbsence(now - (LONG_ABSENCE_MS - 1), now)).toBe(false);
	});

	it("is true once the tab has been away for the threshold", () => {
		expect(isLongAbsence(now - LONG_ABSENCE_MS, now)).toBe(true);
	});
});

describe("isWithinReloadCooldown", () => {
	const now = 1_000_000_000;

	it("allows the first reload", () => {
		expect(isWithinReloadCooldown(null, now)).toBe(false);
	});

	it("blocks a second reload right after the first", () => {
		expect(isWithinReloadCooldown(String(now - 5_000), now)).toBe(true);
	});

	it("allows a reload again once the window has passed", () => {
		expect(isWithinReloadCooldown(String(now - STALE_RELOAD_COOLDOWN_MS), now)).toBe(false);
	});

	it("ignores a value that is not a time or lies in the future", () => {
		expect(isWithinReloadCooldown("not-a-time", now)).toBe(false);
		expect(isWithinReloadCooldown(String(now + 60_000), now)).toBe(false);
	});
});

describe("hasUnsavedEdits", () => {
	it("is false with nothing staged", () => {
		expect(hasUnsavedEdits(undefined, undefined)).toBe(false);
		expect(hasUnsavedEdits({}, [])).toBe(false);
		expect(hasUnsavedEdits({ "1": undefined, "2": {} }, [])).toBe(false);
	});

	it("is true when any server has staged settings", () => {
		expect(hasUnsavedEdits({ "1": undefined, "2": { prefix: "!" } }, [])).toBe(true);
	});

	it("is true when a policy card is being edited", () => {
		expect(hasUnsavedEdits({}, ["policy:mass-ban"])).toBe(true);
	});
});

describe("isChunkLoadError", () => {
	it.each([
		new TypeError(
			"Failed to fetch dynamically imported module: https://wolfstar.rocks/_nuxt/Roles.js",
		),
		new TypeError("error loading dynamically imported module"),
		new TypeError("Importing a module script failed."),
		new Error("Unable to preload CSS for /_nuxt/Roles.css"),
		Object.assign(new Error("Loading chunk 12 failed."), { name: "ChunkLoadError" }),
		"Failed to fetch dynamically imported module",
	])("recognizes %s", (error) => {
		expect(isChunkLoadError(error)).toBe(true);
	});

	it.each([new TypeError("Cannot read properties of undefined"), undefined, null, 42, {}])(
		"leaves %s alone",
		(error) => {
			expect(isChunkLoadError(error)).toBe(false);
		},
	);
});

describe("hasOpenEditor", () => {
	function docWith(options: { dialog?: boolean; active?: object | null }) {
		return {
			activeElement: options.active ?? null,
			querySelector: () => (options.dialog ? {} : null),
		} as unknown as Pick<Document, "activeElement" | "querySelector">;
	}

	it("is false for a plain page", () => {
		expect(hasOpenEditor(docWith({}))).toBe(false);
		expect(hasOpenEditor(docWith({ active: { tagName: "BODY" } }))).toBe(false);
	});

	it("is true while a dialog is open", () => {
		expect(hasOpenEditor(docWith({ dialog: true }))).toBe(true);
	});

	it("is true for a focused text field with a value, false when it is empty", () => {
		expect(hasOpenEditor(docWith({ active: { tagName: "TEXTAREA", value: "draft" } }))).toBe(
			true,
		);
		expect(
			hasOpenEditor(docWith({ active: { tagName: "INPUT", type: "text", value: "" } })),
		).toBe(false);
	});

	it("ignores a focused checkbox", () => {
		expect(
			hasOpenEditor(docWith({ active: { tagName: "INPUT", type: "checkbox", value: "on" } })),
		).toBe(false);
	});
});

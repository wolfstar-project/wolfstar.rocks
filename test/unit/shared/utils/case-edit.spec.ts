import {
	MAXIMUM_CASE_DURATION_LENGTH,
	MAXIMUM_CASE_REASON_LENGTH,
	MAXIMUM_CASE_STAFF_NOTE_LENGTH,
	parseCaseCloseData,
	parseCaseEditData,
} from "#shared/utils/case-edit";
import { describe, expect, it } from "vitest";

describe("parseCaseEditData", () => {
	it("keeps what is given and leaves out the rest", () => {
		expect(parseCaseEditData({ reason: "  Spam  ", notify: true })).toStrictEqual({
			data: { notify: true, reason: "Spam" },
		});
		expect(parseCaseEditData({ duration: " 2h ", staffNote: "Seen twice" })).toStrictEqual({
			data: { duration: "2h", notify: false, staffNote: "Seen twice" },
		});
	});

	it("takes null, and a text of blanks, as removing the reason or the note", () => {
		expect(parseCaseEditData({ reason: null, staffNote: "   " })).toStrictEqual({
			data: { notify: false, reason: null, staffNote: null },
		});
	});

	it("asks for at least one of the three", () => {
		expect(parseCaseEditData({})).toStrictEqual({
			errors: ["body: Give at least one of reason, duration and staffNote."],
		});
		expect(parseCaseEditData({ notify: true }).errors).toHaveLength(1);
	});

	it("refuses what is not an object", () => {
		for (const body of [null, undefined, "text", ["reason"], 3]) {
			expect(parseCaseEditData(body)).toStrictEqual({
				errors: ["body: Expected an object."],
			});
		}
	});

	it("holds the texts to the bot's limits", () => {
		const { errors } = parseCaseEditData({
			duration: "x".repeat(MAXIMUM_CASE_DURATION_LENGTH + 1),
			reason: "x".repeat(MAXIMUM_CASE_REASON_LENGTH + 1),
			staffNote: "x".repeat(MAXIMUM_CASE_STAFF_NOTE_LENGTH + 1),
		});
		expect(errors?.map((line) => line.split(":")[0])).toStrictEqual([
			"reason",
			"staffNote",
			"duration",
		]);
		expect(
			parseCaseEditData({ reason: "x".repeat(MAXIMUM_CASE_REASON_LENGTH) }).errors,
		).toBeUndefined();
	});

	it("refuses an empty duration and values of the wrong type", () => {
		expect(parseCaseEditData({ duration: "  " }).errors?.[0]).toMatch(/^duration:/u);
		expect(parseCaseEditData({ duration: 3600 }).errors?.[0]).toMatch(/^duration:/u);
		expect(parseCaseEditData({ reason: 3 }).errors?.[0]).toMatch(/^reason:/u);
		expect(parseCaseEditData({ reason: "a", notify: "yes" }).errors).toStrictEqual([
			"notify: Expected a boolean.",
		]);
	});
});

describe("parseCaseCloseData", () => {
	it("takes no body as closing without a reason and without telling the member", () => {
		expect(parseCaseCloseData(null)).toStrictEqual({ data: { notify: false, reason: null } });
		expect(parseCaseCloseData(undefined)).toStrictEqual({
			data: { notify: false, reason: null },
		});
		expect(parseCaseCloseData({})).toStrictEqual({ data: { notify: false, reason: null } });
	});

	it("keeps the reason and the notice", () => {
		expect(parseCaseCloseData({ reason: " Appeal accepted ", notify: true })).toStrictEqual({
			data: { notify: true, reason: "Appeal accepted" },
		});
		expect(parseCaseCloseData({ reason: "  " })).toStrictEqual({
			data: { notify: false, reason: null },
		});
	});

	it("refuses a reason that is too long or an odd body", () => {
		expect(
			parseCaseCloseData({ reason: "x".repeat(MAXIMUM_CASE_REASON_LENGTH + 1) }).errors?.[0],
		).toMatch(/^reason:/u);
		expect(parseCaseCloseData("reason")).toStrictEqual({
			errors: ["body: Expected an object."],
		});
	});
});

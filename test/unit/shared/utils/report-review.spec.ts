import { parseReportActionData, parseReportDismissData } from "#shared/utils/report-review";
import { describe, expect, it } from "vitest";

describe("parseReportActionData", () => {
	it("reads an action with its options", () => {
		expect(
			parseReportActionData({
				action: "timeout",
				deleteMessage: true,
				duration: " 2h ",
				notify: true,
				reason: "Spam",
				staffNote: "Second time",
			}),
		).toStrictEqual({
			data: {
				action: "timeout",
				deleteMessage: true,
				duration: "2h",
				notify: true,
				reason: "Spam",
				staffNote: "Second time",
			},
		});
	});

	it("reads what is left out as empty and off", () => {
		expect(parseReportActionData({ action: "warn", staffNote: "  " })).toStrictEqual({
			data: {
				action: "warn",
				deleteMessage: false,
				duration: "",
				notify: false,
				reason: "",
				staffNote: null,
			},
		});
	});

	it("refuses an action a report cannot take", () => {
		expect(parseReportActionData({ action: "dismiss" }).errors).toStrictEqual([
			expect.stringMatching(/^action: /),
		]);
	});

	it("lists every problem of the body", () => {
		const { errors } = parseReportActionData({
			action: "ban",
			notify: "yes",
			reason: "x".repeat(501),
		});
		expect(errors).toStrictEqual([
			expect.stringMatching(/^reason: /),
			expect.stringMatching(/^notify: /),
		]);
	});

	it("refuses a body that is not an object", () => {
		expect(parseReportActionData(["warn"]).errors).toStrictEqual(["body: Expected an object."]);
	});
});

describe("parseReportDismissData", () => {
	it("reads no body as no option", () => {
		expect(parseReportDismissData(null)).toStrictEqual({
			data: { blockReporter: false, deleteMessage: false },
		});
	});

	it("reads the options", () => {
		expect(parseReportDismissData({ blockReporter: true, deleteMessage: true })).toStrictEqual({
			data: { blockReporter: true, deleteMessage: true },
		});
	});

	it("refuses an option that is not a switch", () => {
		expect(parseReportDismissData({ blockReporter: 1 }).errors).toStrictEqual([
			expect.stringMatching(/^blockReporter: /),
		]);
	});
});

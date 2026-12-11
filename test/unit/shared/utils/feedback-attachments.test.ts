import { FeedbackSchema } from "#shared/schemas";
import {
	FEEDBACK_MAX_ATTACHMENT_BYTES,
	FEEDBACK_MAX_ATTACHMENTS,
	FEEDBACK_MAX_MESSAGE_LENGTH,
	feedbackAttachmentProblem,
	formatFeedbackFileSize,
} from "#shared/utils/feedback-attachments";
import * as v from "valibot";
import { describe, expect, it } from "vitest";

describe("feedbackAttachmentProblem", () => {
	it("takes an image of an allowed type and size", () => {
		expect(feedbackAttachmentProblem({ type: "image/png", size: 1024 }, 0)).toBeNull();
		expect(
			feedbackAttachmentProblem(
				{ type: "image/webp", size: FEEDBACK_MAX_ATTACHMENT_BYTES },
				2,
			),
		).toBeNull();
	});

	it("refuses what is not one of the listed image types", () => {
		expect(feedbackAttachmentProblem({ type: "image/svg+xml", size: 10 }, 0)).toBe("type");
		expect(feedbackAttachmentProblem({ type: "application/pdf", size: 10 }, 0)).toBe("type");
		expect(feedbackAttachmentProblem({ type: "", size: 10 }, 0)).toBe("type");
	});

	it("refuses an image over the size limit", () => {
		expect(
			feedbackAttachmentProblem(
				{ type: "image/jpeg", size: FEEDBACK_MAX_ATTACHMENT_BYTES + 1 },
				0,
			),
		).toBe("size");
	});

	it("refuses one more image once the message has its limit", () => {
		expect(
			feedbackAttachmentProblem({ type: "image/gif", size: 10 }, FEEDBACK_MAX_ATTACHMENTS),
		).toBe("limit");
	});

	it("reports the type before the size, and the size before the limit", () => {
		const big = FEEDBACK_MAX_ATTACHMENT_BYTES + 1;
		expect(feedbackAttachmentProblem({ type: "text/plain", size: big }, 99)).toBe("type");
		expect(feedbackAttachmentProblem({ type: "image/png", size: big }, 99)).toBe("size");
	});
});

describe("formatFeedbackFileSize", () => {
	it("shows kilobytes below a megabyte, and never 0 KB", () => {
		expect(formatFeedbackFileSize(0)).toBe("1 KB");
		expect(formatFeedbackFileSize(412 * 1024)).toBe("412 KB");
	});

	it("shows megabytes with one decimal", () => {
		expect(formatFeedbackFileSize(3.25 * 1024 * 1024)).toBe("3.3 MB");
	});
});

describe("FeedbackSchema message", () => {
	const valid = { name: "Ada", email: "ada@example.com" };

	it("takes a message up to the counter's limit", () => {
		const message = "a".repeat(FEEDBACK_MAX_MESSAGE_LENGTH);
		expect(v.safeParse(FeedbackSchema, { ...valid, message }).success).toBe(true);
	});

	it("refuses one character more", () => {
		const message = "a".repeat(FEEDBACK_MAX_MESSAGE_LENGTH + 1);
		expect(v.safeParse(FeedbackSchema, { ...valid, message }).success).toBe(false);
	});
});

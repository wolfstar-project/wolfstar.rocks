/** The images a feedback message can carry, as Sentry takes them with the feedback event. */
export const FEEDBACK_IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"] as const;

/** How many images one message takes: enough to show a problem, little enough to send on a phone. */
export const FEEDBACK_MAX_ATTACHMENTS = 3;

/** The size of one image. The three together stay well under what Sentry accepts in one envelope. */
export const FEEDBACK_MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

/** The longest message, as the form's counter shows it. */
export const FEEDBACK_MAX_MESSAGE_LENGTH = 4000;

/** What stops an image from being added; the form turns each into a sentence. */
export type FeedbackAttachmentProblem = "type" | "size" | "limit";

interface FeedbackFileLike {
	readonly type: string;
	readonly size: number;
}

/**
 * Why `file` cannot join the `current` images of a message, or `null` when it can.
 * The type is checked against the list, never against the file's extension.
 */
export function feedbackAttachmentProblem(
	file: FeedbackFileLike,
	current: number,
): FeedbackAttachmentProblem | null {
	if (!(FEEDBACK_IMAGE_TYPES as readonly string[]).includes(file.type)) return "type";
	if (file.size > FEEDBACK_MAX_ATTACHMENT_BYTES) return "size";
	if (current >= FEEDBACK_MAX_ATTACHMENTS) return "limit";
	return null;
}

/** A size for the list of images: `412 KB`, `3.2 MB`. */
export function formatFeedbackFileSize(bytes: number): string {
	if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

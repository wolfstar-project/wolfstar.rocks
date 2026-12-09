import * as v from "valibot";
import { FEEDBACK_MAX_MESSAGE_LENGTH } from "../utils/feedback-attachments";

export const FeedbackSchema = v.object({
	name: v.pipe(v.string(), v.minLength(1, "Name is required")),
	email: v.pipe(v.string(), v.email("Enter a valid email address")),
	message: v.pipe(
		v.string(),
		v.minLength(10, "Message must be at least 10 characters"),
		v.maxLength(FEEDBACK_MAX_MESSAGE_LENGTH, "Message is too long"),
	),
});

export type FeedbackState = v.InferInput<typeof FeedbackSchema>;

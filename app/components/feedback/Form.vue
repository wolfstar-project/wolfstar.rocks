<template>
	<form
		:id
		ref="form"
		class="feedback-form"
		novalidate
		@submit.prevent="onSubmit"
		@paste="onPaste"
	>
		<ManaTextInput
			v-if="!isDashboard"
			v-model="state.name"
			:label="ts('feedback.name')"
			:placeholder="ts('feedback.name_placeholder')"
			:error-message="errors.name"
			autocomplete="name"
			required
		/>

		<ManaTextInput
			v-if="!isDashboard"
			v-model="state.email"
			type="email"
			:label="ts('feedback.email')"
			:placeholder="ts('feedback.email_placeholder')"
			:error-message="errors.email"
			autocomplete="email"
			required
		/>

		<div class="feedback-message">
			<ManaTextArea
				v-model="state.message"
				:label="ts('feedback.message')"
				:placeholder="ts('feedback.message_placeholder')"
				:error-message="errors.message"
				:rows="5"
				:maxlength="FEEDBACK_MAX_MESSAGE_LENGTH"
				required
			/>
			<!-- Inside the box, as Discord's forms show it; the text area's own limit stops the typing. -->
			<span class="feedback-counter" aria-hidden="true">{{ remaining }}</span>
		</div>

		<ManaField
			:label="ts('feedback.images')"
			:helper-text="
				ts('feedback.images_help', {
					count: FEEDBACK_MAX_ATTACHMENTS,
					size: formatFeedbackFileSize(FEEDBACK_MAX_ATTACHMENT_BYTES),
				})
			"
			:error-message="attachmentError"
		>
			<template #default="{ controlId, describedById }">
				<div
					class="feedback-drop"
					:data-dragging="isDragging ? 'true' : undefined"
					@dragover.prevent="isDragging = true"
					@dragleave="isDragging = false"
					@drop.prevent="onDrop"
				>
					<input
						:id="controlId"
						ref="fileInput"
						type="file"
						:accept="FEEDBACK_IMAGE_TYPES.join(',')"
						multiple
						class="sr-only"
						:aria-describedby="describedById"
						:disabled="isSubmitting || files.length >= FEEDBACK_MAX_ATTACHMENTS"
						@change="onPick"
					/>
					<ManaButton
						variant="secondary"
						size="sm"
						icon="ph:image-bold"
						:disabled="isSubmitting || files.length >= FEEDBACK_MAX_ATTACHMENTS"
						@click="fileInput?.click()"
					>
						{{ ts("feedback.add_images") }}
					</ManaButton>
					<ManaText variant="body-sm/normal" color="text-subtle">
						{{ ts("feedback.drop_hint") }}
					</ManaText>
				</div>

				<ul v-if="attachments.length" class="feedback-files">
					<li
						v-for="attachment in attachments"
						:key="attachment.id"
						class="feedback-file"
					>
						<img :src="attachment.url" alt="" class="feedback-thumb" />
						<div class="flex min-w-0 grow flex-col">
							<ManaText variant="body-sm/medium" color="text-strong" class="truncate">
								{{ attachment.file.name }}
							</ManaText>
							<ManaText variant="body-xs/normal" color="text-subtle">
								{{ formatFeedbackFileSize(attachment.file.size) }}
							</ManaText>
						</div>
						<ManaButton
							variant="icon-only"
							size="sm"
							icon="ph:x-bold"
							:aria-label="
								ts('feedback.remove_image', { name: attachment.file.name })
							"
							:disabled="isSubmitting"
							@click="removeAttachment(attachment.id)"
						/>
					</li>
				</ul>
			</template>
		</ManaField>
	</form>
</template>

<script setup lang="ts">
import { FeedbackSchema as schema, type FeedbackState as Schema } from "#shared/schemas";
import {
	FEEDBACK_IMAGE_TYPES,
	FEEDBACK_MAX_ATTACHMENT_BYTES,
	FEEDBACK_MAX_ATTACHMENTS,
	FEEDBACK_MAX_MESSAGE_LENGTH,
	feedbackAttachmentProblem,
	formatFeedbackFileSize,
	type FeedbackAttachmentProblem,
} from "#shared/utils/feedback-attachments";
import * as v from "valibot";
// The feedback dialog opens on marketing pages too, where no Mana styles load.
import "~/assets/css/mana.css";

/**
 * The feedback form, sent to Sentry. Its submit button lives with whoever shows
 * it (the feedback dialog, the settings dialog) and points at it by `id`.
 */
defineProps<{
	id: string;
}>();

const emit = defineEmits<{
	/** The message was sent; the form is empty again. */
	sent: [];
}>();

/** Whether a message is being sent, for the submit button outside the form. */
const isSubmitting = defineModel<boolean>("submitting", { default: false });
const { ts } = useI18n();
const toast = useToast();
const route = useRoute();
const { user } = useUserSession();
const { effectiveReduceMotion } = useReduceMotion();

const isDashboard = computed(
	() =>
		route.path === "/app" ||
		(route.path.startsWith("/guilds/") && route.path.includes("/manage")),
);

const state = reactive<Schema>({
	name: user.value?.name ?? "",
	email: user.value?.email ?? "",
	message: "",
});

const form = useTemplateRef("form");

// On the dashboard the name and the email are not asked: the signed-in account answers for them.
const activeSchema = computed(() => (isDashboard.value ? v.pick(schema, ["message"]) : schema));

const remaining = computed(() => FEEDBACK_MAX_MESSAGE_LENGTH - state.message.length);

/** The first problem of each field, from the last time the form was submitted. */
const errors = reactive<Partial<Record<keyof Schema, string>>>({});

// A field that was wrong is not marked wrong while it is being corrected.
watch(
	() => ({ ...state }),
	(next, previous) => {
		for (const key of Object.keys(next) as (keyof Schema)[]) {
			if (next[key] !== previous[key]) delete errors[key];
		}
	},
);

// ---- Images -----------------------------------------------------------------

interface Attachment {
	id: number;
	file: File;
	/** An object URL for the thumbnail, revoked when the image goes. */
	url: string;
}

const fileInput = useTemplateRef("fileInput");
const attachments = ref<Attachment[]>([]);
const files = computed(() => attachments.value.map((attachment) => attachment.file));
const attachmentProblem = ref<FeedbackAttachmentProblem | null>(null);
const isDragging = ref(false);
let nextAttachmentId = 0;

const attachmentError = computed(() => {
	switch (attachmentProblem.value) {
		case "type":
			return ts("feedback.image_type_error");
		case "size":
			return ts("feedback.image_size_error", {
				size: formatFeedbackFileSize(FEEDBACK_MAX_ATTACHMENT_BYTES),
			});
		case "limit":
			return ts("feedback.image_limit_error", { count: FEEDBACK_MAX_ATTACHMENTS });
		default:
			return undefined;
	}
});

function addFiles(incoming: Iterable<File>) {
	attachmentProblem.value = null;
	for (const file of incoming) {
		const problem = feedbackAttachmentProblem(file, attachments.value.length);
		if (problem) {
			attachmentProblem.value = problem;
			continue;
		}
		attachments.value.push({
			id: nextAttachmentId++,
			file,
			url: URL.createObjectURL(file),
		});
	}
}

function removeAttachment(id: number) {
	const index = attachments.value.findIndex((attachment) => attachment.id === id);
	const [removed] = attachments.value.splice(index, 1);
	if (removed) URL.revokeObjectURL(removed.url);
	attachmentProblem.value = null;
}

function clearAttachments() {
	for (const attachment of attachments.value) URL.revokeObjectURL(attachment.url);
	attachments.value = [];
	attachmentProblem.value = null;
}

function onPick(event: Event) {
	const input = event.target as HTMLInputElement;
	addFiles(input.files ?? []);
	// So that the same file can be picked again after it was removed.
	input.value = "";
}

function onDrop(event: DragEvent) {
	isDragging.value = false;
	addFiles(event.dataTransfer?.files ?? []);
}

/** A screenshot pasted into the form is added like a picked one. */
function onPaste(event: ClipboardEvent) {
	const images = [...(event.clipboardData?.files ?? [])].filter((file) =>
		file.type.startsWith("image/"),
	);
	if (images.length === 0) return;
	event.preventDefault();
	addFiles(images);
}

onBeforeUnmount(clearAttachments);

// ---- Sending ----------------------------------------------------------------

async function onSubmit() {
	if (!import.meta.client || isSubmitting.value) return;

	for (const key of Object.keys(errors)) delete errors[key as keyof Schema];
	const result = v.safeParse(activeSchema.value, { ...state }, { abortPipeEarly: true });
	if (!result.success) {
		for (const issue of result.issues) {
			const key = issue.path?.[0]?.key as keyof Schema | undefined;
			if (key && !errors[key]) errors[key] = issue.message;
		}
		await nextTick();
		return onInvalid();
	}

	isSubmitting.value = true;
	try {
		// Loaded on submit: the SDK is not needed to render the form, and the
		// component test runner cannot import it at module load.
		const Sentry = await import("@sentry/nuxt");
		if (!Sentry.getClient()) throw new Error(ts("feedback.unavailable"));

		const sentFiles = await Promise.all(
			attachments.value.map(async ({ file }) => ({
				filename: file.name,
				contentType: file.type,
				data: new Uint8Array(await file.arrayBuffer()),
			})),
		);

		Sentry.captureFeedback(
			{
				name: state.name,
				email: state.email,
				message: state.message,
			},
			{ attachments: sentFiles },
		);

		state.message = "";
		clearAttachments();
		emit("sent");

		toast.add({
			color: "success",
			description: ts("feedback.sent_toast_description"),
			icon: "heroicons:check-circle",
			title: ts("feedback.sent_title"),
		});
	} catch (error) {
		toast.add({
			color: "error",
			description: ts("feedback.send_failed_description", {
				message: error instanceof Error ? error.message : ts("common.please_try_again"),
			}),
			icon: "heroicons:x-circle",
			title: ts("feedback.send_failed_title"),
		});
	} finally {
		isSubmitting.value = false;
	}
}

/** Brings the first wrong field into view, and says that the form was not sent. */
function onInvalid() {
	const first = form.value?.querySelector<HTMLElement>('[aria-invalid="true"]');
	first?.scrollIntoView({
		behavior: effectiveReduceMotion.value ? "auto" : "smooth",
		block: "center",
	});
	first?.focus({ preventScroll: true });
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.feedback-form {
	@apply flex flex-col gap-5;
}

/* Discord's form labels: small capitals, the red asterisk Mana already draws after them. */
.feedback-form :deep(.mana-field-label) {
	@apply text-xs tracking-wide uppercase;
	font-weight: 700;
}

.feedback-message {
	@apply relative;
}

.feedback-message :deep(.mana-text-area-native) {
	/* Room for the counter under the last line. */
	padding-block-end: 1.75rem;
}

.feedback-counter {
	@apply pointer-events-none absolute right-3 bottom-2 font-mono text-xs tabular-nums;
	color: var(--text-subtle);
}

.feedback-drop {
	@apply flex flex-wrap items-center gap-3 rounded-lg border border-dashed px-3 py-2.5;
	border-color: var(--border-normal);
}

.feedback-drop[data-dragging="true"] {
	background-color: color-mix(in oklab, var(--text-brand, var(--color-primary)) 10%, transparent);
	border-color: var(--text-brand, var(--color-primary));
}

.feedback-files {
	@apply mt-2 flex flex-col gap-2;
}

.feedback-file {
	@apply flex items-center gap-3 rounded-lg border p-2;
	border-color: var(--border-subtle);
}

.feedback-thumb {
	@apply size-10 shrink-0 rounded-md object-cover;
}
</style>

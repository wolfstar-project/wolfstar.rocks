import { FeedbackForm } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const captureFeedback = vi.hoisted(() => vi.fn());
const getClient = vi.hoisted(() => vi.fn());
/** What the ingest answers to the next feedback. */
const ingest = vi.hoisted(() => ({ status: 200 }));

vi.mock("@sentry/nuxt", () => ({ captureFeedback, getClient }));

const mounted: { unmount: () => void }[] = [];

async function mountForm() {
	const wrapper = await mountSuspended(FeedbackForm, {
		props: { id: "feedback-test" },
		attachTo: document.body,
	});
	mounted.push(wrapper);
	return wrapper;
}

function image(name: string, type = "image/png", size = 2048) {
	return new File([new Uint8Array(size)], name, { type });
}

function pick(files: File[]) {
	const input = document.querySelector<HTMLInputElement>('input[type="file"]');
	if (!input) throw new Error("no file input");
	// A change event reads `input.files`, which only a DataTransfer can fill.
	const transfer = new DataTransfer();
	for (const file of files) transfer.items.add(file);
	input.files = transfer.files;
	input.dispatchEvent(new Event("change", { bubbles: true }));
}

async function fill(wrapper: Awaited<ReturnType<typeof mountForm>>) {
	await wrapper.find('input[type="text"]').setValue("Ada");
	await wrapper.find('input[type="email"]').setValue("ada@example.com");
	await wrapper.find("textarea").setValue("The button does nothing on Safari.");
}

describe("FeedbackForm", () => {
	beforeEach(() => {
		ingest.status = 200;
		let hook:
			| ((event: { event_id?: string }, response: { statusCode: number }) => void)
			| undefined;
		// Like the SDK: a feedback is sent after `captureFeedback` returned its id.
		captureFeedback.mockReset().mockImplementation(() => {
			queueMicrotask(() => hook?.({ event_id: "evt1" }, { statusCode: ingest.status }));
			return "evt1";
		});
		getClient.mockReset().mockReturnValue({
			on: (_name: string, callback: typeof hook) => {
				hook = callback;
				return () => {};
			},
		});
		vi.stubGlobal(
			"URL",
			Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL() {} }),
		);
	});

	afterEach(() => {
		for (const wrapper of mounted.splice(0)) wrapper.unmount();
		vi.unstubAllGlobals();
	});

	it("counts down from the message limit inside the box", async () => {
		const wrapper = await mountForm();
		expect(wrapper.find(".feedback-counter").text()).toBe("4000");
		await wrapper.find("textarea").setValue("hello");
		expect(wrapper.find(".feedback-counter").text()).toBe("3995");
	});

	it("lists a picked image and takes it away again", async () => {
		const wrapper = await mountForm();
		pick([image("crash.png")]);
		await vi.waitFor(() => expect(wrapper.find(".feedback-file").exists()).toBe(true));
		expect(wrapper.find(".feedback-file").text()).toContain("crash.png");

		await wrapper.find(".feedback-file button").trigger("click");
		expect(wrapper.find(".feedback-file").exists()).toBe(false);
	});

	it("takes a pasted screenshot, and still pastes the text that came with it", async () => {
		const wrapper = await mountForm();
		const file = image("image.png");
		const withText = new Event("paste", { bubbles: true, cancelable: true });
		Object.defineProperty(withText, "clipboardData", {
			value: { files: [file], types: ["Files", "text/plain"] },
		});
		wrapper.find("form").element.dispatchEvent(withText);
		await vi.waitFor(() => expect(wrapper.findAll(".feedback-file")).toHaveLength(1));
		expect(withText.defaultPrevented).toBe(false);

		const imageOnly = new Event("paste", { bubbles: true, cancelable: true });
		Object.defineProperty(imageOnly, "clipboardData", {
			value: { files: [image("image.png")], types: ["Files"] },
		});
		wrapper.find("form").element.dispatchEvent(imageOnly);
		await vi.waitFor(() => expect(wrapper.findAll(".feedback-file")).toHaveLength(2));
		expect(imageOnly.defaultPrevented).toBe(true);
	});

	it("takes away the one that was chosen when two share a name", async () => {
		const wrapper = await mountForm();
		pick([image("image.png", "image/png", 1024), image("image.png", "image/png", 4096)]);
		await vi.waitFor(() => expect(wrapper.findAll(".feedback-file")).toHaveLength(2));

		await wrapper.findAll(".feedback-file")[0]?.find("button").trigger("click");
		await vi.waitFor(() => expect(wrapper.findAll(".feedback-file")).toHaveLength(1));
		expect(wrapper.find(".feedback-file").text()).toContain("4 KB");
	});

	it("hands the focus back to the drop area when an image is taken away", async () => {
		const wrapper = await mountForm();
		pick([image("crash.png")]);
		await vi.waitFor(() => expect(wrapper.find(".feedback-file").exists()).toBe(true));
		await wrapper.find(".feedback-file button").trigger("click");
		await vi.waitFor(() =>
			expect(document.activeElement).toBe(wrapper.find('[data-slot="base"]').element),
		);
	});

	it("says why a file that is not an image was not added", async () => {
		const wrapper = await mountForm();
		pick([image("notes.txt", "text/plain")]);
		await vi.waitFor(() => expect(wrapper.text()).toContain("Only PNG, JPEG, GIF and WebP"));
		expect(wrapper.find(".feedback-file").exists()).toBe(false);
	});

	it("keeps no more than three images", async () => {
		const wrapper = await mountForm();
		pick([image("1.png"), image("2.png"), image("3.png"), image("4.png")]);
		await vi.waitFor(() => expect(wrapper.findAll(".feedback-file")).toHaveLength(3));
		expect(wrapper.text()).toContain("up to 3 images");
	});

	it("does not send a message that is too short, and marks the field", async () => {
		const wrapper = await mountForm();
		await wrapper.find('input[type="text"]').setValue("Ada");
		await wrapper.find('input[type="email"]').setValue("ada@example.com");
		await wrapper.find("textarea").setValue("short");
		await wrapper.find("form").trigger("submit");

		await vi.waitFor(() =>
			expect(wrapper.find("textarea").attributes("aria-invalid")).toBe("true"),
		);
		expect(captureFeedback).not.toHaveBeenCalled();
	});

	it("sends the message to Sentry with its images as attachments", async () => {
		const wrapper = await mountForm();
		await fill(wrapper);
		pick([image("crash.png", "image/png", 16)]);
		await vi.waitFor(() => expect(wrapper.find(".feedback-file").exists()).toBe(true));
		await wrapper.find("form").trigger("submit");

		await vi.waitFor(() => expect(captureFeedback).toHaveBeenCalledTimes(1));
		const [feedback, hint] = captureFeedback.mock.calls[0] ?? [];
		expect(feedback).toEqual({
			name: "Ada",
			email: "ada@example.com",
			message: "The button does nothing on Safari.",
		});
		expect(hint.attachments).toHaveLength(1);
		expect(hint.attachments[0]).toMatchObject({
			filename: "crash.png",
			contentType: "image/png",
		});
		expect(hint.attachments[0].data).toBeInstanceOf(Uint8Array);
		expect(hint.attachments[0].data).toHaveLength(16);
		expect(wrapper.emitted("sent")).toHaveLength(1);
		expect(wrapper.find(".feedback-file").exists()).toBe(false);
	});

	it("keeps the message and does not say it was sent when the ingest refuses it", async () => {
		ingest.status = 403;
		const wrapper = await mountForm();
		await fill(wrapper);
		await wrapper.find("form").trigger("submit");

		await vi.waitFor(() => expect(captureFeedback).toHaveBeenCalledTimes(1));
		// The form is free again once the answer came.
		await vi.waitFor(() =>
			expect(wrapper.emitted("update:submitting")?.at(-1)).toEqual([false]),
		);
		expect(wrapper.emitted("sent")).toBeUndefined();
		expect(wrapper.find("textarea").element.value).toBe("The button does nothing on Safari.");
	});

	it("does not say it sent anything when Sentry is not set up", async () => {
		getClient.mockReturnValue(undefined);
		const wrapper = await mountForm();
		await fill(wrapper);
		await wrapper.find("form").trigger("submit");

		await vi.waitFor(() => expect(getClient).toHaveBeenCalled());
		expect(captureFeedback).not.toHaveBeenCalled();
		expect(wrapper.emitted("sent")).toBeUndefined();
	});
});

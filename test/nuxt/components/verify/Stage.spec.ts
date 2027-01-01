import type { VerificationPassState } from "~/composables/useVerifyPage";
import { mockComponent, mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import VerifyStage from "~/components/verify/Stage.vue";

// A captcha the member solves at once: Cloudflare's script is not loaded.
// `mockComponent` is hoisted above the imports, so the factory imports Vue itself.
mockComponent("VerifyTurnstile", async () => {
	const { defineComponent, h, onMounted } = await import("vue");
	return defineComponent({
		// The listener comes through as an attribute of the stand-in.
		inheritAttrs: false,
		setup: (_props, { attrs, expose }) => {
			expose({ reset: () => undefined });
			onMounted(() =>
				(attrs.onToken as ((token: string) => void) | undefined)?.("turnstile-token"),
			);
			return () => h("div");
		},
	});
});

const step = {
	captchaSiteKey: "site-key",
	expiresAt: null,
	kind: "captcha",
	memberRowId: "40",
	stageId: "5",
	stageName: "Human check",
} as const;

async function mountStage(pass: VerificationPassState = { state: "idle" }) {
	const wrapper = await mountSuspended(VerifyStage, {
		props: { guildName: "WolfStar HQ", pass, refreshing: false, signingIn: false, step },
	});
	await nextTick();
	return wrapper;
}

function verifyButton(wrapper: Awaited<ReturnType<typeof mountStage>>) {
	const found = wrapper.findAll("button").find((button) => button.text() === "Verify");
	if (!found) {
		throw new Error("expected the Verify button");
	}
	return found;
}

describe("VerifyStage", () => {
	it("sends the solved captcha for the row and the stage it shows", async () => {
		const wrapper = await mountStage();

		await verifyButton(wrapper).trigger("click");

		expect(wrapper.emitted("verify")).toStrictEqual([
			[{ memberRowId: "40", stageId: "5", turnstileToken: "turnstile-token" }],
		]);
	});

	it("needs a new captcha after a refusal, and says why", async () => {
		const wrapper = await mountStage();

		await wrapper.setProps({ pass: { code: "captcha", state: "refused" } });
		await nextTick();

		expect(wrapper.find('[role="alert"]').text()).toContain("The captcha didn't pass.");
		expect(verifyButton(wrapper).attributes("disabled")).toBeDefined();
	});

	it.each([
		["Expired", "Your time for this stage ran out."],
		["Stale", "This stage changed."],
		["NotMember", "You're not a member of this server."],
		["Refused", "WolfStar couldn't give you the role of this stage."],
		["Failed", "Something went wrong."],
	] as const)("words the bot's %s", async (code, message) => {
		const wrapper = await mountStage({ error: { code, detail: "" }, state: "failed" });

		expect(wrapper.find('[role="alert"]').text()).toContain(message);
	});
});

import type { VerificationVerifyPage } from "#shared/utils/verification";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";
import { useVerifyPage } from "~/composables/useVerifyPage";
import { server } from "~~/test/nuxt/msw";

mockNuxtImport("useUserSession", () => () => ({ loggedIn: ref(true), ready: ref(true) }));

/** The page of a member who waits at a captcha stage. */
function waitingAt(stageId: string): VerificationVerifyPage {
	return {
		checks: { captcha: true, connections: false, sharedBans: false },
		guild: { iconUrl: null, id: "1", name: "WolfStar HQ" },
		signedIn: true,
		state: "waiting",
		step: {
			captchaSiteKey: null,
			expiresAt: null,
			kind: "captcha",
			memberRowId: "9",
			stageId,
			stageName: `Stage ${stageId}`,
		},
	};
}

/** Opens the page at stage 4, and has the site refuse the pass and show `next` after it. */
async function refuseAndShow(guildId: string, code: string, next: string) {
	let shown = "4";
	server.use(
		http.get(`/api/verify/${guildId}`, () => HttpResponse.json(waitingAt(shown))),
		http.post(`/api/verify/${guildId}`, () => {
			shown = next;
			return HttpResponse.json({ data: { code }, statusCode: 409 }, { status: 409 });
		}),
	);

	let verifyPage!: ReturnType<typeof useVerifyPage>;
	const wrapper = await mountSuspended({
		render: () => null,
		setup() {
			verifyPage = useVerifyPage(guildId);
		},
	});
	const stageId = () => {
		const page = verifyPage.page.value;
		return page?.state === "waiting" && "stageId" in page.step ? page.step.stageId : null;
	};
	await vi.waitFor(() => expect(stageId()).toBe("4"));
	await verifyPage.verify({ memberRowId: "9", stageId: "4" });
	return { stageId, verifyPage, wrapper };
}

describe("useVerifyPage", () => {
	it("drops a refusal once the page shows another stage", async () => {
		const { stageId, verifyPage, wrapper } = await refuseAndShow("701", "notWaiting", "5");

		await vi.waitFor(() => expect(stageId()).toBe("5"));
		await vi.waitFor(() => expect(verifyPage.pass.value).toStrictEqual({ state: "idle" }));
		wrapper.unmount();
	});

	it("keeps a refusal while the page shows the stage it is about", async () => {
		const { verifyPage, wrapper } = await refuseAndShow("702", "captcha", "4");

		await vi.waitFor(() => expect(verifyPage.status.value).toBe("success"));
		expect(verifyPage.pass.value).toStrictEqual({ code: "captcha", state: "refused" });
		wrapper.unmount();
	});
});

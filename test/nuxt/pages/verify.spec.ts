import type { VerificationVerifyPage, VerificationVerifyStep } from "#shared/utils/verification";
import type { VerificationPassState } from "~/composables/useVerifyPage";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import VerifyPage from "~/pages/verify/[guild].vue";
import { jsonResolver, server } from "~~/test/nuxt/msw";

const GUILD_ID = "254360814063058944";

const mockLoggedIn = ref(true);
const mockPage = ref<VerificationVerifyPage | null>(null);
// What the route answers whoever asks: the guild and its checks.
const mockGuest = ref<Pick<VerificationVerifyPage, "guild" | "checks"> | null>(null);
const mockPass = ref<VerificationPassState>({ state: "idle" });
const mockStatus = ref<"idle" | "pending" | "success" | "error">("success");
const mockVerify = vi.fn();
const mockError = ref<{ statusCode: number } | null>(null);
const mockSignIn = vi.fn();
const mockRefresh = vi.fn();

// The page signs in with the module's own `useSignIn("social")`. Its client calls
// the page's origin (`app/auth.config.ts`), and the endpoint answers without a
// redirect so the test page stays put.
server.use(
	http.post(
		`${window.location.origin}/api/auth/sign-in/social`,
		jsonResolver(async (request) => {
			mockSignIn(await request.json());
			return { redirect: false };
		}),
	),
);

mockNuxtImport("useVerifyPage", () => () => ({
	error: mockError,
	guest: computed(() =>
		mockGuest.value ? { checks: mockGuest.value.checks, guild: mockGuest.value.guild } : null,
	),
	page: mockPage,
	pass: mockPass,
	ready: computed(() => true),
	refresh: mockRefresh,
	signedIn: computed(() => mockLoggedIn.value),
	status: mockStatus,
	verify: mockVerify,
}));

type TrustStep = Extract<VerificationVerifyStep, { kind: "trust" }>;

/** The trust check, as the page shows it to a member who has enough. */
function trustStep(overrides: Partial<TrustStep> = {}): TrustStep {
	return {
		captcha: false,
		captchaSiteKey: null,
		expiresAt: null,
		kind: "trust",
		memberRowId: "9",
		minimumTrust: 2,
		needsConnections: false,
		stageId: "4",
		stageName: "Trust check",
		trust: { level: 2, linkedAccounts: 1, missing: [] },
		...overrides,
	};
}

const SERVER = {
	checks: { captcha: false, connections: true, sharedBans: true },
	guild: { iconUrl: null, id: GUILD_ID, name: "WolfStar HQ" },
	signedIn: true,
} as const;

function waiting(step: VerificationVerifyStep): VerificationVerifyPage {
	return { ...SERVER, state: "waiting", step };
}

// Unmounted after each test, so a page left from an earlier one does not hear
// the window's events of the next.
const mounted: { unmount: () => void }[] = [];

async function mountPage() {
	// The captcha loads Cloudflare's script; the page is tested without it.
	const wrapper = await mountSuspended(VerifyPage, {
		global: { stubs: { VerifyTurnstile: true } },
		route: `/verify/${GUILD_ID}`,
	});
	mounted.push(wrapper);
	await nextTick();
	return wrapper;
}

function verifyButton(wrapper: Awaited<ReturnType<typeof mountPage>>) {
	return wrapper.findAll("button").find((button) => button.text() === "Verify");
}

describe("verification page", () => {
	afterEach(() => {
		for (const wrapper of mounted.splice(0)) wrapper.unmount();
	});

	beforeEach(() => {
		vi.clearAllMocks();
		mockLoggedIn.value = true;
		mockPage.value = waiting(trustStep());
		mockGuest.value = SERVER;
		mockPass.value = { state: "idle" };
		mockStatus.value = "success";
		mockError.value = null;
	});

	it("serves a captcha stage, which asks for no trust", async () => {
		mockPage.value = waiting({
			captchaSiteKey: "1x00000000000000000000AA",
			expiresAt: Date.parse("2026-11-27T12:10:00.000Z"),
			kind: "captcha",
			memberRowId: "9",
			stageId: "5",
			stageName: "Human check",
		});
		const wrapper = await mountPage();

		expect(wrapper.find("h2").text()).toBe("Pass the stage Human check");
		expect(wrapper.text()).toContain("Pass it before");
		expect(wrapper.text()).not.toContain("Your trust:");
		expect(wrapper.text()).toContain("Solve the captcha first.");
		expect(verifyButton(wrapper)!.attributes("disabled")).toBeDefined();
	});

	it.each([
		["discord", "is in Discord. Press the button of the verification message."],
		["nativeOnboarding", "Finish Discord's onboarding of WolfStar HQ first."],
	] as const)("sends a member to Discord for a %s step", async (kind, body) => {
		mockPage.value = waiting({ kind, stageName: "Pick an emoji" });
		const wrapper = await mountPage();

		expect(wrapper.find("h2").text()).toBe("Pass the stage Pick an emoji");
		expect(wrapper.text()).toContain(body);
		expect(wrapper.find(`a[href="https://discord.com/channels/${GUILD_ID}"]`).exists()).toBe(
			true,
		);
		expect(verifyButton(wrapper)).toBeUndefined();
	});

	it("shows the next stage to a member who passed one and still waits", async () => {
		mockPass.value = { state: "done" };
		mockPage.value = waiting({ kind: "discord", stageName: "Server rules" });
		const wrapper = await mountPage();

		expect(wrapper.find('[role="status"]').text()).toContain("Stage passed.");
		expect(wrapper.find("h2").text()).toBe("Pass the stage Server rules");
	});

	it("asks a visitor to sign in with Discord, and comes back here", async () => {
		mockLoggedIn.value = false;
		mockPage.value = null;
		const wrapper = await mountPage();

		expect(wrapper.find("h1").text()).toBe("Verify your account");
		expect(wrapper.text()).toContain("WolfStar HQ checks the accounts that join it.");
		expect(wrapper.text()).toContain("Sign in to verify");
		const signIn = wrapper.findAll("button").find((b) => b.text() === "Sign in with Discord");
		await signIn!.trigger("click");

		await vi.waitFor(() =>
			expect(mockSignIn).toHaveBeenCalledWith(
				expect.objectContaining({
					callbackURL: `/oauth/callback?next=${encodeURIComponent(`/verify/${GUILD_ID}`)}`,
					provider: "discord",
					// The server counts the linked accounts, so the first sign-in asks for them.
					scopes: ["connections"],
				}),
			),
		);
	});

	it("shows the trust of a waiting member and lets them verify", async () => {
		mockVerify.mockResolvedValue({ state: "done" });
		const wrapper = await mountPage();

		expect(wrapper.text()).toContain("WolfStar HQ");
		expect(wrapper.text()).toContain("Your trust: Trusted.");
		expect(wrapper.find('[aria-current="step"]').text()).toContain("Trusted");

		await verifyButton(wrapper)!.trigger("click");
		expect(mockVerify).toHaveBeenCalledExactlyOnceWith({ memberRowId: "9", stageId: "4" });
	});

	it("says what is missing below the minimum, and holds the Verify button", async () => {
		mockPage.value = waiting(
			trustStep({
				needsConnections: true,
				trust: { level: 1, linkedAccounts: 0, missing: ["linkedAccount", "avatar"] },
			}),
		);
		const wrapper = await mountPage();

		expect(wrapper.text()).toContain("To reach Trusted:");
		expect(wrapper.text()).toContain("Link a Steam, GitHub, Twitch, X or Reddit account");
		expect(wrapper.text()).toContain("Use an avatar of your own.");
		expect(verifyButton(wrapper)!.attributes("disabled")).toBeDefined();

		const link = wrapper.findAll("button").find((b) => b.text() === "Link your accounts");
		await link!.trigger("click");
		await vi.waitFor(() =>
			expect(mockSignIn).toHaveBeenCalledWith(
				expect.objectContaining({ scopes: ["connections"] }),
			),
		);
	});

	it("measures the trust again when a member below the minimum fixed it", async () => {
		mockPage.value = waiting(
			trustStep({ trust: { level: 1, linkedAccounts: 0, missing: ["avatar"] } }),
		);
		const wrapper = await mountPage();

		const again = wrapper.findAll("button").find((b) => b.text() === "Check again");
		await again!.trigger("click");
		expect(mockRefresh).toHaveBeenCalledTimes(1);

		// Back from Discord in another tab: the page reads the trust again by itself.
		window.dispatchEvent(new Event("focus"));
		expect(mockRefresh).toHaveBeenCalledTimes(2);
	});

	it("does not read the trust again on focus once it is enough", async () => {
		await mountPage();

		window.dispatchEvent(new Event("focus"));
		expect(mockRefresh).not.toHaveBeenCalled();
	});

	it("waits for the captcha before it lets the member verify", async () => {
		mockPage.value = waiting(
			trustStep({ captcha: true, captchaSiteKey: "1x00000000000000000000AA" }),
		);
		const wrapper = await mountPage();

		expect(wrapper.text()).toContain("Solve the captcha first.");
		expect(verifyButton(wrapper)!.attributes("disabled")).toBeDefined();
	});

	it("tells the member they are in once the bot let them in", async () => {
		mockPass.value = { state: "done" };
		mockPage.value = { ...SERVER, state: "verified" };
		const wrapper = await mountPage();

		expect(wrapper.find("h2").text()).toBe("You're in. Head back to Discord.");
	});

	it("shows the bot's reason when it could not let them in", async () => {
		mockPass.value = {
			error: { code: "RoleNotManageable", detail: "Verified" },
			state: "failed",
		};
		const wrapper = await mountPage();

		expect(wrapper.find('[role="alert"]').text()).toBe(
			"WolfStar couldn't give you the role of this stage. Tell the moderators, then try again.",
		);
	});

	it.each([
		["unavailable", "There's no verification here"],
		["notStopped", "Nothing to verify"],
		["verified", "You're already verified"],
		["failed", "You didn't pass"],
		["kicked", "You were removed from the server"],
		["banned", "You were banned from the server"],
		["left", "You left the server"],
	] as const)("words the %s state", async (state, title) => {
		mockPage.value = { ...SERVER, state };
		const wrapper = await mountPage();

		expect(wrapper.find("h2").text()).toBe(title);
		expect(verifyButton(wrapper)).toBeUndefined();
	});

	it("words a refusal of the page by its code", async () => {
		mockPass.value = { code: "sharedBan", state: "refused" };
		const wrapper = await mountPage();

		expect(wrapper.find('[role="alert"]').text()).toContain("shared ban list");
	});

	it("moves the focus to the next stage when the one it was on goes away", async () => {
		const wrapper = await mountPage();
		document.body.append(wrapper.element);
		mockPass.value = { code: "notWaiting", state: "refused" };
		await vi.waitFor(() => expect(document.activeElement?.getAttribute("role")).toBe("alert"));

		mockPage.value = waiting(trustStep({ stageId: "5", stageName: "Second look" }));
		mockPass.value = { state: "idle" };

		await vi.waitFor(() =>
			expect(document.activeElement?.textContent?.trim()).toBe("Pass the stage Second look"),
		);
	});

	it("moves the focus to where the member stands when no stage is left", async () => {
		const wrapper = await mountPage();
		document.body.append(wrapper.element);
		mockPass.value = { code: "notWaiting", state: "refused" };
		await vi.waitFor(() => expect(document.activeElement?.getAttribute("role")).toBe("alert"));

		mockPage.value = { ...SERVER, state: "verified" };

		await vi.waitFor(() =>
			expect(document.activeElement?.textContent?.trim()).toBe("You're already verified"),
		);
	});

	it("leaves the focus where it is when the page is only read again", async () => {
		const wrapper = await mountPage();
		document.body.append(wrapper.element);
		verifyButton(wrapper)!.element.focus();

		mockPage.value = waiting(
			trustStep({ trust: { level: 3, linkedAccounts: 2, missing: [] } }),
		);
		await nextTick();
		await nextTick();

		expect(document.activeElement).toBe(verifyButton(wrapper)!.element);
	});

	it("offers a retry when the page cannot load", async () => {
		mockPage.value = null;
		mockGuest.value = null;
		mockStatus.value = "error";
		const wrapper = await mountPage();

		expect(wrapper.find('[role="alert"]').text()).toContain("Couldn't load this page");
	});

	it("says WolfStar is not in a server it does not know", async () => {
		mockPage.value = null;
		mockGuest.value = null;
		mockStatus.value = "error";
		mockError.value = { statusCode: 404 };
		const wrapper = await mountPage();

		expect(wrapper.find("h2").text()).toBe("WolfStar isn't in this server");
	});
});

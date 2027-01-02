import type { MaybeRefOrGetter } from "vue";

/** Why the page refused to pass the member before writing anything for the bot. */
export type VerificationPassRefusal =
	| "unavailable"
	| "notWaiting"
	| "sharedBan"
	| "trust"
	| "captcha"
	| "captchaUnavailable"
	| "rateLimited"
	| "generic";

/** Where the member's own verification stands on the page. */
export type VerificationPassState =
	| { state: "idle" }
	| { state: "sending" }
	| VerificationRequestOutcome
	| { state: "refused"; code: VerificationPassRefusal };

const REFUSAL_CODES = new Set<string>([
	"unavailable",
	"notWaiting",
	"sharedBan",
	"trust",
	"captcha",
	"captchaUnavailable",
]);

function readRefusal(error: unknown): VerificationPassRefusal {
	if (readVerificationRouteStatus(error) === 429) return "rateLimited";
	const code = readVerificationRouteCode(error);
	return code !== null && REFUSAL_CODES.has(code) ? (code as VerificationPassRefusal) : "generic";
}

/**
 * The verification page of a guild for whoever opens it: signed out, the
 * guild and what its page checks; signed in, where the member stands and the
 * stage they pass here, and the call that passes it. Passing writes a request
 * the bot acts on, so the page asks for it until the bot passed the member or
 * said why not.
 */
export function useVerifyPage(
	guildId: MaybeRefOrGetter<string>,
	polling: VerificationPolling = {},
) {
	const id = computed(() => toValue(guildId));
	// The page reads the session here, so it has one place that tells who opens it.
	const { loggedIn, ready } = useUserSession();
	const signedIn = computed(() => loggedIn.value);

	const asyncData = useLazyAsyncData(
		() => `verify:${id.value}:${signedIn.value ? "member" : "guest"}`,
		() => $fetch<VerificationVerifyResponse>(`/api/verify/${id.value}`),
		{ server: false, watch: [id, signedIn] },
	);

	/** The member's page, once the route answered for a signed-in member. */
	const page = computed<VerificationVerifyPage | null>(() => {
		const response = asyncData.data.value;
		return response && response.signedIn !== false ? response : null;
	});
	/** The guild and its checks, whoever asked. */
	const guest = computed<Pick<VerificationVerifyGuestPage, "guild" | "checks"> | null>(() => {
		const response = asyncData.data.value;
		return response ? { checks: response.checks, guild: response.guild } : null;
	});

	const pass = ref<VerificationPassState>({ state: "idle" });

	/** Whether the page shows a stage that is not the one of `body`: why that one was refused is not about it. */
	function showsAnotherStage(body: VerificationVerifyBody): boolean {
		const current = page.value;
		if (current?.state !== "waiting" || !("stageId" in current.step)) return false;
		return (
			current.step.stageId !== body.stageId || current.step.memberRowId !== body.memberRowId
		);
	}

	/** Asks the bot to pass the member at a stage of the page. */
	async function verify(body: VerificationVerifyBody): Promise<VerificationPassState> {
		const guild = id.value;
		pass.value = { state: "sending" };
		let requestId: string;
		try {
			({ id: requestId } = await $fetch<{ id: string }>(`/api/verify/${guild}`, {
				body,
				method: "POST",
			}));
		} catch (error) {
			pass.value = { code: readRefusal(error), state: "refused" };
			// What keeps the account below the minimum, or where the member
			// stands, may have changed.
			void asyncData.refresh().then(() => {
				if (pass.value.state === "refused" && showsAnotherStage(body)) {
					pass.value = { state: "idle" };
				}
			});
			return pass.value;
		}
		const outcome = await settleVerificationRequest(
			() => $fetch<VerificationRequestState>(`/api/verify/${guild}/requests/${requestId}`),
			polling,
		);
		// The page is read again first, so a member who passed sees their next
		// stage, or that they are in, and never the stage they just passed.
		if (outcome.state === "done") await asyncData.refresh();
		pass.value = outcome;
		return outcome;
	}

	return {
		error: asyncData.error,
		guest,
		page,
		pass,
		ready: computed(() => ready.value),
		refresh: asyncData.refresh,
		signedIn,
		status: asyncData.status,
		verify,
	};
}

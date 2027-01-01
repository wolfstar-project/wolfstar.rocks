<template>
	<section class="verify-card" :aria-labelledby="headingId">
		<h2 :id="headingId" tabindex="-1" class="text-base font-bold focus:outline-none">
			{{ ts("verify.stage.title", { stage: step.stageName }) }}
		</h2>
		<p class="text-sm leading-relaxed text-toned">
			{{
				step.kind === "trust"
					? ts("verify.waiting.body", { server: guildName })
					: ts("verify.stage.captcha_body", { server: guildName })
			}}
		</p>
		<p v-if="step.expiresAt !== null" class="text-[0.8125rem] text-muted">
			{{ ts("verify.stage.deadline") }}
			<NuxtTime :locale :datetime="step.expiresAt" date-style="medium" time-style="short" />
		</p>

		<template v-if="step.kind === 'trust'">
			<VerifyTrustMeter :level="step.trust.level" :minimum="step.minimumTrust" />

			<div v-if="step.trust.missing.length > 0" class="flex flex-col gap-1.5">
				<h3 class="text-sm font-semibold">
					{{
						ts("verify.waiting.to_reach", {
							level: ts(VERIFICATION_TRUST_KEYS[step.minimumTrust]),
						})
					}}
				</h3>
				<ul class="list-disc pl-5 text-sm text-toned">
					<li v-for="gap in step.trust.missing" :key="gap">
						{{ ts(VERIFICATION_GAP_KEYS[gap]) }}
					</li>
				</ul>
			</div>

			<div v-if="step.needsConnections" class="verify-note">
				<UIcon
					name="ic:round-link"
					class="mt-0.5 size-4 shrink-0 text-primary"
					aria-hidden="true"
				/>
				<div class="flex flex-col items-start gap-2">
					<span>{{ ts("verify.waiting.connections") }}</span>
					<UButton
						color="neutral"
						variant="outline"
						size="sm"
						:loading="signingIn"
						@click="emit('linkAccounts')"
					>
						{{ ts("verify.waiting.link_accounts") }}
					</UButton>
				</div>
			</div>
		</template>

		<VerifyTurnstile
			v-if="needsCaptcha && step.captchaSiteKey"
			ref="turnstile"
			:site-key="step.captchaSiteKey"
			@token="token = $event"
		/>

		<p v-if="message" ref="messageRef" tabindex="-1" class="verify-error" role="alert">
			{{ message }}
		</p>

		<div class="flex flex-wrap items-center gap-3">
			<UButton
				color="primary"
				:loading="pass.state === 'sending'"
				:disabled="!canVerify"
				@click="submit"
			>
				{{ ts("verify.waiting.verify") }}
			</UButton>
			<span v-if="pass.state === 'sending'" class="text-[0.8125rem] text-muted">
				{{ ts("verify.waiting.sending") }}
			</span>
			<template v-else-if="belowMinimum">
				<span class="text-[0.8125rem] text-muted">
					{{ ts("verify.waiting.below_minimum") }}
				</span>
				<UButton
					color="neutral"
					variant="outline"
					size="sm"
					:loading="refreshing"
					@click="emit('refresh')"
				>
					{{ ts("verify.waiting.check_again") }}
				</UButton>
			</template>
			<span v-else-if="needsCaptcha && !token" class="text-[0.8125rem] text-muted">
				{{
					step.captchaSiteKey
						? ts("verify.waiting.captcha_first")
						: ts("verify.result.captcha_unavailable")
				}}
			</span>
		</div>

		<p class="verify-note">
			<UIcon
				name="ic:round-info"
				class="mt-0.5 size-4 shrink-0 text-primary"
				aria-hidden="true"
			/>
			<span>{{ ts("verify.reads") }}</span>
		</p>
	</section>
</template>

<script setup lang="ts">
import type {
	VerificationRequestError,
	VerificationVerifyBody,
	VerificationVerifyStep,
} from "#shared/utils/verification";
import type { VerificationPassRefusal, VerificationPassState } from "~/composables/useVerifyPage";

/**
 * The stage a member passes on the verification page: the trust check, or a
 * captcha. WolfStar passes them for it in Discord, so the page only asks.
 */
const { guildName, step, pass } = defineProps<{
	guildName: string;
	step: Extract<VerificationVerifyStep, { kind: "trust" | "captcha" }>;
	/** Where the request to pass the stage stands. */
	pass: VerificationPassState;
	refreshing: boolean;
	signingIn: boolean;
}>();

const emit = defineEmits<{
	verify: [body: VerificationVerifyBody];
	refresh: [];
	linkAccounts: [];
}>();

const { ts } = useI18n();
const { locale } = useAppLocale();

const headingId = useId();
const messageRef = useTemplateRef<HTMLElement>("messageRef");
const turnstile = useTemplateRef<{ reset: () => void }>("turnstile");
const token = ref<string | null>(null);

const belowMinimum = computed(() => step.kind === "trust" && step.trust.level < step.minimumTrust);
// The trust check goes on without the captcha on a site that has none.
const needsCaptcha = computed(
	() => step.kind === "captcha" || (step.captcha && step.captchaSiteKey !== null),
);
const canVerify = computed(
	() =>
		pass.state !== "sending" &&
		!belowMinimum.value &&
		(!needsCaptcha.value || token.value !== null),
);

// A member below the minimum fixes it on Discord, in another tab: the trust is
// measured again when they come back, so Verify opens without a reload.
useEventListener(
	() => (import.meta.client ? window : undefined),
	"focus",
	() => {
		if (belowMinimum.value) {
			emit("refresh");
		}
	},
);

function submit() {
	if (!canVerify.value) {
		return;
	}
	emit("verify", {
		memberRowId: step.memberRowId,
		stageId: step.stageId,
		...(token.value === null ? null : { turnstileToken: token.value }),
	});
}

// A token is good once: a refusal or a failure needs a new one, and its reason
// takes the focus.
watch(
	() => pass.state,
	async (state) => {
		if (state === "sending" || state === "idle") {
			return;
		}
		token.value = null;
		turnstile.value?.reset();
		await nextTick();
		messageRef.value?.focus();
	},
);

const REFUSAL_KEYS: Record<VerificationPassRefusal, string> = {
	captcha: "verify.result.captcha",
	captchaUnavailable: "verify.result.captcha_unavailable",
	generic: "verify.result.refused",
	notWaiting: "verify.result.not_waiting",
	rateLimited: "verify.result.rate_limited",
	sharedBan: "verify.result.shared_ban",
	trust: "verify.result.trust",
	unavailable: "verify.result.unavailable",
};

/** What the member reads when the bot could not pass them: most codes are for the moderators to fix. */
function failureKey(code: VerificationRequestError["code"]): string {
	switch (code) {
		case "Expired":
			return "verify.failures.expired";
		case "NotMember":
			return "verify.failures.not_member";
		case "UnknownGuild":
			return "verify.result.unavailable";
		case "MissingPermissions":
		case "Refused":
		case "RoleNotManageable":
			return "verify.failures.role_refused";
		case "Stale":
			return "verify.failures.stale";
		default:
			return "verify.failures.failed";
	}
}

const message = computed(() => {
	switch (pass.state) {
		case "failed":
			return ts(failureKey(pass.error.code));
		case "timeout":
			return ts("verify.result.timeout");
		case "unreachable":
			return ts("verify.result.unreachable");
		case "refused":
			return ts(REFUSAL_KEYS[pass.code]);
		default:
			return null;
	}
});
</script>

<style scoped>
@reference "@/assets/css/main.css";

.verify-card {
	@apply flex flex-col gap-4 rounded-xl p-5 sm:p-6;
	background-color: var(--ui-bg-elevated, var(--color-base-200));
	border: 1px solid var(--home-border-subtle);
}

.verify-note {
	@apply flex items-start gap-2 text-[0.8125rem] leading-normal text-muted;
}

.verify-error {
	@apply rounded-lg px-3 py-2.5 text-[0.8125rem] leading-normal focus:outline-none;
	background-color: color-mix(in oklab, var(--color-error) 12%, transparent);
	border: 1px solid color-mix(in oklab, var(--color-error) 40%, transparent);
}
</style>

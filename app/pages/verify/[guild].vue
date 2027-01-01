<template>
	<div class="mx-auto flex w-full max-w-140 flex-col gap-5 px-4 py-10 sm:py-16">
		<header class="flex items-center gap-3.5">
			<img
				v-if="guild?.iconUrl"
				:src="guild.iconUrl"
				alt=""
				width="48"
				height="48"
				class="size-12 shrink-0 rounded-2xl"
			/>
			<span v-else class="verify-initials" aria-hidden="true">{{ initials }}</span>
			<div class="min-w-0">
				<h1 ref="headingRef" tabindex="-1" class="text-xl font-bold focus:outline-none">
					{{ ts("verify.title") }}
				</h1>
				<p class="truncate text-[0.8125rem] text-muted">
					{{ guild ? guild.name : ts("verify.a_server") }}
				</p>
			</div>
		</header>

		<ClientOnly>
			<!-- The heading takes the focus once the page knows where the member stands. -->
			<div ref="contentRef" :aria-busy="isLoading || undefined">
				<section v-if="isLoading" class="verify-card" :aria-label="ts('verify.loading')">
					<USkeleton class="h-5 w-2/3" />
					<USkeleton class="h-4 w-full" />
					<USkeleton class="h-9 w-40" />
				</section>

				<section
					v-else-if="!loggedIn"
					class="verify-card"
					:aria-labelledby="stateHeadingId"
				>
					<h2 :id="stateHeadingId" tabindex="-1" class="verify-heading">
						{{ ts("verify.guest.title") }}
					</h2>
					<p class="text-sm leading-relaxed text-toned">
						{{
							ts("verify.guest.body", {
								server: guild?.name ?? ts("verify.this_server"),
							})
						}}
					</p>
					<p class="verify-note">
						<UIcon
							name="ic:round-info"
							class="mt-0.5 size-4 shrink-0 text-primary"
							aria-hidden="true"
						/>
						<span>{{ ts("verify.reads") }}</span>
					</p>
					<div>
						<UButton
							color="primary"
							icon="ph:discord-logo-fill"
							:loading="signingIn"
							@click="signIn(false)"
						>
							{{ ts("verify.guest.sign_in") }}
						</UButton>
					</div>
				</section>

				<section
					v-else-if="!page"
					class="verify-card"
					role="alert"
					:aria-labelledby="stateHeadingId"
				>
					<h2 :id="stateHeadingId" tabindex="-1" class="verify-heading">
						{{
							unknownGuild
								? ts("verify.unknown_title")
								: ts("verify.load_failed_title")
						}}
					</h2>
					<p class="text-sm text-toned">
						{{
							unknownGuild ? ts("verify.unknown_body") : ts("verify.load_failed_body")
						}}
					</p>
					<div v-if="!unknownGuild">
						<UButton color="neutral" variant="outline" @click="refresh()">
							{{ ts("verify.retry") }}
						</UButton>
					</div>
				</section>

				<section
					v-else-if="pass.state === 'done' && page.state !== 'waiting'"
					class="verify-card verify-card--success"
					:aria-labelledby="stateHeadingId"
				>
					<UIcon
						name="heroicons:check-circle"
						class="size-9 text-success"
						aria-hidden="true"
					/>
					<h2 :id="stateHeadingId" ref="resultRef" tabindex="-1" class="verify-result">
						{{ ts("verify.done_title") }}
					</h2>
					<p class="text-sm text-toned">
						{{ ts("verify.done_body", { server: page.guild.name }) }}
					</p>
					<div>
						<UButton
							color="primary"
							:to="discordLink"
							target="_blank"
							rel="noopener"
							icon="ph:discord-logo-fill"
						>
							{{ ts("verify.open_discord") }}
						</UButton>
					</div>
				</section>

				<div v-else-if="page.state === 'waiting'" class="flex flex-col gap-4">
					<!-- They passed a stage here, and the next one is below. -->
					<p
						v-if="pass.state === 'done'"
						ref="resultRef"
						tabindex="-1"
						class="verify-passed"
						role="status"
					>
						<UIcon
							name="heroicons:check-circle"
							class="size-5 shrink-0 text-success"
							aria-hidden="true"
						/>
						{{ ts("verify.stage.passed") }}
					</p>

					<VerifyStage
						v-if="page.step.kind === 'trust' || page.step.kind === 'captcha'"
						:key="`${page.step.memberRowId}:${page.step.stageId}`"
						:guild-name="page.guild.name"
						:step="page.step"
						:pass="pass"
						:refreshing="status === 'pending'"
						:signing-in="signingIn"
						@verify="submit"
						@refresh="refresh()"
						@link-accounts="signIn(true)"
					/>

					<section v-else class="verify-card" :aria-labelledby="stateHeadingId">
						<h2 :id="stateHeadingId" tabindex="-1" class="verify-heading">
							{{
								page.step.stageName === null
									? ts("verify.stage.discord_title")
									: ts("verify.stage.title", { stage: page.step.stageName })
							}}
						</h2>
						<p class="text-sm leading-relaxed text-toned">
							{{
								page.step.kind === "nativeOnboarding"
									? ts("verify.stage.native_body", { server: page.guild.name })
									: ts("verify.stage.discord_body", { server: page.guild.name })
							}}
						</p>
						<div>
							<UButton
								color="primary"
								:to="discordLink"
								target="_blank"
								rel="noopener"
								icon="ph:discord-logo-fill"
							>
								{{ ts("verify.open_discord") }}
							</UButton>
						</div>
					</section>
				</div>

				<section v-else class="verify-card" :aria-labelledby="stateHeadingId">
					<h2 :id="stateHeadingId" tabindex="-1" class="verify-heading">
						{{ ts(STATE_COPY[page.state].title) }}
					</h2>
					<p class="text-sm leading-relaxed text-toned">
						{{ ts(STATE_COPY[page.state].body, { server: page.guild.name }) }}
					</p>
					<div v-if="OPENS_DISCORD.has(page.state)">
						<UButton
							color="neutral"
							variant="outline"
							:to="discordLink"
							target="_blank"
							rel="noopener"
							icon="ph:discord-logo-fill"
						>
							{{ ts("verify.open_discord") }}
						</UButton>
					</div>
				</section>
			</div>

			<template #fallback>
				<section class="verify-card" :aria-label="ts('verify.loading')">
					<USkeleton class="h-5 w-2/3" />
					<USkeleton class="h-4 w-full" />
				</section>
			</template>
		</ClientOnly>
	</div>
</template>

<script setup lang="ts">
import type { VerificationVerifyBody, VerificationVerifyState } from "#shared/utils/verification";
// A sign-in leaves for Discord and comes back here; the transition would
// freeze the page mid-flight.
definePageMeta({ viewTransition: false });

const { ts } = useI18n();
const route = useRoute();

const guildId = computed(() => {
	const value = route.params.guild;
	return (Array.isArray(value) ? value[0] : value) ?? "";
});

const {
	error,
	guest,
	page,
	pass,
	ready,
	refresh,
	signedIn: loggedIn,
	status,
	verify,
} = useVerifyPage(guildId);

const stateHeadingId = useId();
const headingRef = useTemplateRef<HTMLElement>("headingRef");
const resultRef = useTemplateRef<HTMLElement>("resultRef");
const contentRef = useTemplateRef<HTMLElement>("contentRef");

const isLoading = computed(
	() =>
		!ready.value ||
		(loggedIn.value && !page.value && (status.value === "idle" || status.value === "pending")),
);

// A server WolfStar is not in has no page at all.
const unknownGuild = computed(() => readVerificationRouteStatus(error.value) === 404);

// Signed out too, the route names the server.
const guild = computed(() => guest.value?.guild ?? null);
const initials = computed(() =>
	(guild.value?.name ?? "?")
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((word) => word.charAt(0).toUpperCase())
		.join(""),
);
const discordLink = computed(() => `https://discord.com/channels/${guildId.value}`);

const STATE_COPY: Record<
	Exclude<VerificationVerifyState, "waiting">,
	{ title: string; body: string }
> = {
	banned: { body: "verify.states.banned_body", title: "verify.states.banned_title" },
	failed: { body: "verify.states.failed_body", title: "verify.states.failed_title" },
	kicked: { body: "verify.states.kicked_body", title: "verify.states.kicked_title" },
	left: { body: "verify.states.left_body", title: "verify.states.left_title" },
	notStopped: {
		body: "verify.states.not_stopped_body",
		title: "verify.states.not_stopped_title",
	},
	unavailable: {
		body: "verify.states.unavailable_body",
		title: "verify.states.unavailable_title",
	},
	verified: { body: "verify.states.verified_body", title: "verify.states.verified_title" },
};

/** The states a member goes on from in the server. */
const OPENS_DISCORD: ReadonlySet<VerificationVerifyState> = new Set([
	"verified",
	"notStopped",
	"failed",
]);

async function submit(body: VerificationVerifyBody) {
	const result = await verify(body);
	if (result.state !== "done") return;
	await nextTick();
	resultRef.value?.focus();
}

// The page lands with the focus on its heading once it knows where the member stands.
watch(isLoading, async (loading, wasLoading) => {
	if (wasLoading && !loading) {
		await nextTick();
		headingRef.value?.focus();
	}
});

/** What the page shows of the member: the stage they are on, or where they stand. */
const shown = computed(() => {
	const current = page.value;
	if (!current) return null;
	if (current.state !== "waiting") return current.state;
	const { step } = current;
	return "stageId" in step
		? `${step.memberRowId}:${step.stageId}`
		: `${step.kind}:${step.stageName}`;
});

// A stage that goes away takes the focus with it: the heading of what took its
// place gets it, and says what that is. A stage passed here has its own result.
watch(shown, async (now, before) => {
	if (now === null || before === null) return;
	if (pass.value.state === "sending" || pass.value.state === "done") return;
	await nextTick();
	if (document.activeElement === null || document.activeElement === document.body) {
		contentRef.value?.querySelector<HTMLElement>("h2")?.focus();
	}
});

// Signs in again with Discord and comes back here; asks for `connections`
// when the server counts the linked accounts.
const signInDiscord = useSignIn("social");
const signingIn = computed(() => signInDiscord.status.value === "pending");
async function signIn(connections: boolean) {
	await signInDiscord.execute(
		verifySignInOptions(guildId.value, {
			connections: connections || guest.value?.checks.connections === true,
		}),
	);
}

useSeoMeta({
	description: () => ts("verify.seo_description"),
	robots: "noindex, nofollow",
	title: () => (guild.value ? `${ts("verify.title")} · ${guild.value.name}` : ts("verify.title")),
});
</script>

<style scoped>
@reference "@/assets/css/main.css";

.verify-card {
	@apply flex flex-col gap-4 rounded-xl p-5 sm:p-6;
	background-color: var(--ui-bg-elevated, var(--color-base-200));
	border: 1px solid var(--home-border-subtle);
}

.verify-card--success {
	@apply items-start;
}

.verify-initials {
	@apply flex size-12 shrink-0 items-center justify-center rounded-2xl text-base font-bold text-primary;
	background-color: color-mix(in oklab, var(--color-primary) 15%, transparent);
}

.verify-note {
	@apply flex items-start gap-2 text-[0.8125rem] leading-normal text-muted;
}

.verify-heading {
	@apply text-base font-bold focus:outline-none;
}

.verify-result {
	@apply text-lg font-bold focus:outline-none;
}

.verify-passed {
	@apply flex items-center gap-2 text-sm font-semibold text-toned focus:outline-none;
}
</style>

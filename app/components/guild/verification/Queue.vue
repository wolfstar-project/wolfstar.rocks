<template>
	<section class="console-card" data-sentry-mask :aria-labelledby="headingId">
		<div class="jg-heading">
			<h2 :id="headingId">{{ ts("guild_settings.verification.queue.title") }}</h2>
			<span class="jg-heading-rule" aria-hidden="true"></span>
			<ManaButton
				variant="icon-only"
				size="xs"
				:loading="queue.status.value === 'pending'"
				:aria-label="ts('guild_settings.verification.queue.refresh')"
				@click="queue.refresh()"
				icon="ic:round-refresh"
			/>
		</div>
		<p class="mt-1.5 text-[0.8125rem] leading-normal text-muted">
			{{ ts("guild_settings.verification.queue.help") }}
		</p>

		<div
			class="mt-4 mb-1 flex flex-wrap gap-2"
			role="group"
			:aria-label="ts('guild_settings.verification.queue.filter_aria')"
		>
			<button
				v-for="option in filters"
				:key="option.value"
				type="button"
				class="jg-filter"
				:aria-pressed="option.value === filter"
				@click="filter = option.value"
			>
				{{ option.label }}
				<span class="text-[0.6875rem] text-muted tabular-nums">{{ option.count }}</span>
			</button>
		</div>

		<!-- What becomes of a request is read out, wherever the focus is. -->
		<p class="sr-only" role="status">{{ announcement }}</p>

		<div v-if="isLoading" class="mt-3 flex flex-col gap-3">
			<USkeleton v-for="n in 2" :key="n" class="h-20 w-full rounded-lg" />
		</div>

		<div v-else-if="hasFailed" class="mt-3 flex flex-col items-start gap-2" role="alert">
			<p class="text-[0.8125rem] text-toned">
				{{ ts("guild_settings.verification.queue.load_failed") }}
			</p>
			<ManaButton variant="secondary" size="sm" @click="queue.refresh()">
				{{ ts("guild_settings.verification.rules.retry") }}
			</ManaButton>
		</div>

		<p v-else-if="rows.length === 0" class="mt-2.5 text-[0.8125rem] leading-normal text-muted">
			{{ ts("guild_settings.verification.queue.empty") }}
		</p>

		<ul v-else :aria-label="ts('guild_settings.verification.queue.list_aria')">
			<li v-for="row in rows" :key="row.entry.id" class="jg-row">
				<div class="flex flex-wrap items-center gap-2.5">
					<UAvatar
						:src="row.entry.member.avatarUrl ?? undefined"
						:alt="row.name"
						size="sm"
						class="shrink-0"
						aria-hidden="true"
					/>
					<span class="text-sm font-semibold">{{ row.name }}</span>
					<GuildLogsPill v-if="row.trust" :tone="row.trust.tone">
						{{ row.trust.label }}
					</GuildLogsPill>
					<span v-if="row.created" class="text-xs text-muted">{{ row.created }}</span>
					<span class="hidden flex-1 @lg:block"></span>
					<span class="flex items-center gap-2.5">
						<GuildLogsPill :tone="row.statusTone">{{ row.statusLabel }}</GuildLogsPill>
						<time
							class="text-xs whitespace-nowrap text-muted tabular-nums"
							:datetime="row.datetime"
							:title="row.fullDate"
						>
							{{ row.at }}
						</time>
					</span>
				</div>
				<p
					class="jg-row-indent flex flex-wrap gap-x-3 text-[0.8125rem] leading-normal text-toned"
				>
					<span v-if="row.entry.ruleName">
						{{ ts("guild_settings.verification.queue.stopped_by") }}
						<strong class="text-highlighted">{{ row.entry.ruleName }}</strong>
					</span>
					<span v-if="row.entry.stageName">
						{{ ts("guild_settings.verification.queue.stage") }}
						<strong class="text-highlighted">{{ row.entry.stageName }}</strong>
					</span>
					<span v-if="row.entry.flagged" class="text-muted">{{ row.signals }}</span>
				</p>

				<div
					v-if="row.entry.status === 'Waiting'"
					class="jg-row-indent flex flex-col gap-1.5"
				>
					<p
						v-if="row.request?.state === 'sending'"
						class="flex items-center gap-2 text-[0.8125rem] text-muted"
					>
						<UIcon
							name="heroicons:arrow-path"
							class="size-4 animate-spin"
							aria-hidden="true"
						/>
						{{ ts("guild_settings.verification.queue.sending") }}
					</p>
					<template v-else>
						<div class="flex flex-col gap-2 @lg:flex-row">
							<ManaButton
								variant="primary"
								size="sm"
								class="justify-center"
								:aria-label="
									ts('guild_settings.verification.queue.verify_aria', {
										name: row.name,
									})
								"
								@click="verify(row.entry)"
							>
								{{ ts("guild_settings.verification.queue.verify") }}
							</ManaButton>
							<ManaButton
								variant="critical-secondary"
								size="sm"
								class="justify-center"
								:aria-label="
									ts('guild_settings.verification.queue.kick_aria', {
										name: row.name,
									})
								"
								@click="openKick(row.entry)"
							>
								{{ ts("guild_settings.verification.queue.kick") }}
							</ManaButton>
						</div>
						<p v-if="row.requestMessage" class="text-[0.8125rem] text-error">
							{{ row.requestMessage }}
						</p>
					</template>
				</div>
				<p v-else class="jg-row-indent text-xs text-muted">{{ row.decision }}</p>
			</li>
		</ul>

		<div v-if="queue.hasMore.value && rows.length > 0" class="mt-3">
			<ManaButton
				variant="secondary"
				size="sm"
				:loading="queue.loadingMore.value"
				@click="loadMore"
			>
				{{ ts("guild_settings.verification.queue.load_more") }}
			</ManaButton>
		</div>

		<ManaModal
			:open="kickTarget !== null"
			:title="ts('guild_settings.verification.queue.kick_title', { name: kickName })"
			:subtitle="ts('guild_settings.verification.queue.kick_description')"
			@update:open="!$event && (kickTarget = null)"
		>
			<template #default>
				<form :id="kickFormId" novalidate @submit.prevent="confirmKick">
					<UFormField :label="ts('guild_settings.verification.queue.reason')">
						<ManaTextArea
							v-model="kickReason"
							:rows="3"
							autosize
							:maxlength="VerificationRuleLimits.reason"
							:placeholder="
								ts('guild_settings.verification.queue.reason_placeholder')
							"
						/>
						<template #hint>
							<span class="text-xs text-muted tabular-nums">
								{{
									ts("guild_settings.verification.notices.count", {
										count: kickReason.length,
										max: VerificationRuleLimits.reason,
									})
								}}
							</span>
						</template>
					</UFormField>
				</form>
			</template>
			<template #footer>
				<div class="flex w-full justify-end gap-2">
					<ManaButton variant="secondary" @click="kickTarget = null">
						{{ ts("guild_settings.verification.editor.cancel") }}
					</ManaButton>
					<ManaButton variant="critical-primary" type="submit" :form="kickFormId">
						{{ ts("guild_settings.verification.queue.kick_confirm") }}
					</ManaButton>
				</div>
			</template>
		</ManaModal>
	</section>
</template>

<script setup lang="ts">
import type { VerificationQueueEntry, VerificationQueueFilter } from "#shared/utils/verification";
import type {
	VerificationActionResult,
	VerificationRowRequest,
	useVerificationQueue,
} from "~/composables/useVerificationQueue";
/**
 * The members the verification had wait or stopped this week, by where they are now, with Verify
 * and Kick for the ones who wait. Neither is done here: each writes a request
 * the bot acts on, and the row says "Sending…" until it has.
 */
const { queue } = defineProps<{
	queue: ReturnType<typeof useVerificationQueue>;
}>();

const filter = defineModel<VerificationQueueFilter>("filter", { required: true });

const i18n = useI18n();
const { ts } = i18n;
const { timeLocale } = useAppLocale();
const toast = useToast();

const headingId = useId();
const kickFormId = useId();

const FILTER_KEYS: Record<VerificationQueueFilter, string> = {
	all: "guild_settings.verification.queue.filters.all",
	Banned: "guild_settings.verification.queue.filters.banned",
	Failed: "guild_settings.verification.queue.filters.failed",
	Kicked: "guild_settings.verification.queue.filters.kicked",
	Verified: "guild_settings.verification.queue.filters.verified",
	Waiting: "guild_settings.verification.queue.filters.waiting",
};

const filters = computed(() =>
	VerificationQueueFilters.map((value) => ({
		count: queue.counts.value[value],
		label: ts(FILTER_KEYS[value]),
		value,
	})),
);

const isLoading = computed(
	() =>
		(queue.status.value === "idle" || queue.status.value === "pending") &&
		queue.entries.value.length === 0,
);
const hasFailed = computed(
	() => queue.status.value === "error" && queue.entries.value.length === 0,
);

function memberName(entry: VerificationQueueEntry): string {
	return `@${entry.member.username}`;
}

const REFUSAL_KEYS = {
	generic: "guild_settings.verification.requests.generic",
	invalid: "guild_settings.verification.requests.invalid",
	notWaiting: "guild_settings.verification.requests.not_waiting",
	unknown: "guild_settings.verification.requests.unknown",
} as const;

/** What a request that did not go through says on its row. */
function requestMessage(request: VerificationRowRequest | undefined): string | null {
	switch (request?.state) {
		case "failed":
			return ts("guild_settings.verification.requests.failed", {
				reason: ts(verificationFailureKey(request.error.code)),
			});
		case "timeout":
			return ts("guild_settings.verification.requests.timeout");
		case "unreachable":
			return ts("guild_settings.verification.requests.unreachable");
		case "refused":
			return ts(REFUSAL_KEYS[request.code]);
		default:
			return null;
	}
}

const rows = computed(() => {
	const now = Date.now();
	return queue.entries.value.map((entry) => {
		const request = queue.rowRequests.value[entry.id];
		const created = new Date(entry.createdAt);
		return {
			at: formatActivityTime(created, new Date(now), timeLocale.value),
			created:
				entry.accountCreatedAt === null
					? null
					: ts("guild_settings.verification.queue.created", {
							ago: formatVerificationAgo(
								entry.accountCreatedAt,
								now,
								timeLocale.value,
							),
						}),
			datetime: created.toISOString(),
			decision: verificationDecision(entry, i18n),
			entry,
			fullDate: created.toLocaleString(timeLocale.value),
			name: memberName(entry),
			request,
			requestMessage: requestMessage(request),
			signals: verificationSignals(entry, i18n),
			statusLabel: ts(VERIFICATION_STATUS_KEYS[entry.status]),
			statusTone: VERIFICATION_STATUS_TONES[entry.status],
			trust:
				entry.trust === null
					? null
					: {
							label: ts(VERIFICATION_TRUST_KEYS[entry.trust]),
							tone: VERIFICATION_TRUST_TONES[entry.trust],
						},
		};
	});
});

const announcement = ref("");

function report(
	entry: VerificationQueueEntry,
	kind: "Verify" | "Kick",
	result: VerificationActionResult,
) {
	const name = memberName(entry);
	if (result.state === "done") {
		const title =
			kind === "Verify"
				? ts("guild_settings.verification.queue.verified_title", { name })
				: ts("guild_settings.verification.queue.kicked_title", { name });
		const description =
			kind === "Verify"
				? ts("guild_settings.verification.queue.verified_description")
				: ts("guild_settings.verification.queue.kicked_description");
		announcement.value = title;
		toast.add({ color: "success", description, icon: "heroicons:check-circle", title });
		return;
	}
	const message = requestMessage({ ...result, kind }) ?? "";
	announcement.value = message;
	toast.add({
		color: result.state === "timeout" ? "warning" : "error",
		description: message,
		icon: "heroicons:x-circle",
		title: ts("guild_settings.verification.requests.title", { name }),
	});
}

async function verify(entry: VerificationQueueEntry) {
	announcement.value = ts("guild_settings.verification.queue.sending");
	report(entry, "Verify", await queue.act(entry.id, "Verify"));
}

const kickTarget = ref<VerificationQueueEntry | null>(null);
const kickReason = ref("");
const kickName = computed(() => (kickTarget.value ? memberName(kickTarget.value) : ""));

function openKick(entry: VerificationQueueEntry) {
	kickReason.value = "";
	kickTarget.value = entry;
}

async function confirmKick() {
	const entry = kickTarget.value;
	if (!entry) return;
	const reason = kickReason.value;
	kickTarget.value = null;
	announcement.value = ts("guild_settings.verification.queue.sending");
	report(entry, "Kick", await queue.act(entry.id, "Kick", reason));
}

async function loadMore() {
	try {
		await queue.loadMore();
	} catch {
		toast.add({
			color: "error",
			description: ts("guild_settings.verification.queue.load_failed"),
			icon: "heroicons:x-circle",
			title: ts("guild_settings.verification.queue.load_more_failed"),
		});
	}
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.jg-heading {
	@apply flex items-center gap-3;
}

.jg-heading h2 {
	@apply text-[1.0625rem] font-semibold whitespace-nowrap;
}

.jg-heading-rule {
	@apply h-px flex-1;
	background-color: var(--console-border);
}

/* The design's pill filters: a quiet outline, and the picked one tinted. */
.jg-filter {
	@apply inline-flex h-7.5 cursor-pointer items-center gap-1.5 rounded-full bg-transparent px-3 text-[0.8125rem] font-semibold text-toned;
	border: 1px solid var(--console-border);
	transition: background-color 150ms ease;
}

.jg-filter:hover {
	background-color: var(--console-hover);
}

.jg-filter[aria-pressed="true"] {
	@apply text-highlighted;
	background-color: color-mix(in srgb, var(--color-primary) 12%, transparent);
	border-color: var(--color-primary);
}

.jg-filter:focus-visible {
	outline: 2px solid var(--color-primary);
	outline-offset: 2px;
}

.jg-row {
	@apply flex flex-col gap-2 py-3.5;
	border-top: 1px solid var(--home-border-subtle);
}

/* Lined up under the name, past the avatar; flush on a phone. */
.jg-row-indent {
	@apply @lg:pl-9.5;
}
</style>

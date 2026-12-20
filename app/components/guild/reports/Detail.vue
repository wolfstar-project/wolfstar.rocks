<template>
	<USlideover
		v-model:open="open"
		side="right"
		:content="{ onCloseAutoFocus: (event: Event) => emit('closeAutoFocus', event) }"
		:title="report ? ts('guild_settings.reports.queue.detail.title', { id: report.id }) : ''"
		:description="ts('guild_settings.reports.queue.detail.description')"
		:ui="{
			content: 'max-w-full sm:max-w-md',
			description: 'sr-only',
			footer: 'flex flex-col gap-2',
		}"
	>
		<template #body>
			<dl v-if="report" class="report-detail">
				<div>
					<dt>{{ ts("guild_settings.reports.queue.columns.status") }}</dt>
					<dd>
						<GuildLogsPill :tone="REPORT_STATUS_TONES[report.status]">
							{{ ts(REPORT_STATUS_LABEL_KEYS[report.status]) }}
						</GuildLogsPill>
					</dd>
				</div>
				<div>
					<dt>{{ ts("guild_settings.reports.queue.columns.filed") }}</dt>
					<dd>
						<time :datetime="report.createdAt">{{ filedAt }}</time>
					</dd>
				</div>
				<div class="report-detail-wide">
					<dt>{{ ts("guild_settings.reports.queue.detail.member") }}</dt>
					<dd>
						<span class="font-semibold text-highlighted">{{
							reportTargetName(report.targetTag)
						}}</span>
						<span class="ml-2 font-mono text-xs text-muted">{{ report.targetId }}</span>
					</dd>
				</div>
				<div class="report-detail-wide">
					<dt>{{ ts("guild_settings.reports.queue.detail.reporter") }}</dt>
					<dd>
						<div v-if="report.reporterMember" class="report-member">
							<UAvatar
								v-bind="auditLogMemberAvatar(report.reporterMember)"
								size="sm"
							/>
							<div class="min-w-0">
								<p class="truncate font-semibold text-highlighted">
									{{ auditLogMemberName(report.reporterMember) }}
								</p>
								<p class="font-mono text-xs text-muted">{{ report.reporterId }}</p>
							</div>
						</div>
						<p v-else class="text-muted">
							{{ ts("guild_settings.reports.queue.detail.reporter_anonymous") }}
						</p>
					</dd>
				</div>
				<div v-if="otherReports > 0" class="report-detail-wide">
					<button
						type="button"
						class="report-link"
						@click="emit('filterMember', report.targetId)"
					>
						{{ tc("guild_settings.reports.queue.detail.other_reports", otherReports) }}
					</button>
				</div>
				<div class="report-detail-wide">
					<dt>{{ ts("guild_settings.reports.queue.detail.reason") }}</dt>
					<dd>{{ report.reason }}</dd>
				</div>
				<div v-if="messageUrl !== null" class="report-detail-wide">
					<dt>{{ ts("guild_settings.reports.queue.detail.message") }}</dt>
					<dd>
						<p v-if="report.content">{{ report.content }}</p>
						<p v-if="report.attachments.length > 0" class="text-muted">
							{{
								tc(
									"guild_settings.reports.queue.detail.attachments",
									report.attachments.length,
								)
							}}
						</p>
						<a
							:href="messageUrl"
							target="_blank"
							rel="noopener noreferrer"
							class="report-link"
						>
							{{ ts("guild_settings.reports.queue.detail.open_message") }}
						</a>
					</dd>
				</div>
				<div v-if="report.moderatorMember" class="report-detail-wide">
					<dt>{{ ts("guild_settings.reports.queue.detail.closed_by") }}</dt>
					<dd>
						<div class="report-member">
							<UAvatar
								v-bind="auditLogMemberAvatar(report.moderatorMember)"
								size="sm"
							/>
							<div class="min-w-0">
								<p class="truncate font-semibold text-highlighted">
									{{ auditLogMemberName(report.moderatorMember) }}
								</p>
								<p class="font-mono text-xs text-muted">{{ report.moderatorId }}</p>
							</div>
						</div>
					</dd>
				</div>
				<div v-if="outcome !== null" class="report-detail-wide">
					<dt>{{ ts("guild_settings.reports.queue.detail.outcome") }}</dt>
					<dd>
						<p>{{ outcome }}</p>
						<NuxtLink v-if="caseUrl !== null" :to="caseUrl" class="report-link">
							{{
								ts("guild_settings.reports.queue.detail.open_case", {
									case: report.caseId ?? 0,
								})
							}}
						</NuxtLink>
					</dd>
				</div>
			</dl>
		</template>

		<template v-if="report?.status === 'Open'" #footer>
			<ManaButton
				variant="critical-primary"
				icon="ic:round-gavel"
				full-width
				@click="emit('review', 'action')"
			>
				{{ ts("guild_settings.reports.queue.review.take_action") }}
			</ManaButton>
			<ManaButton
				variant="secondary"
				icon="ic:round-check"
				full-width
				@click="emit('review', 'dismiss')"
			>
				{{ ts("guild_settings.reports.queue.review.dismiss") }}
			</ManaButton>
		</template>
	</USlideover>
</template>

<script setup lang="ts">
import type { ReportEntry } from "#shared/types/report";

/**
 * One report, in a panel at the side of the queue: who was reported and why,
 * the message, how it was closed, and for an open one the buttons that action
 * or dismiss it, which the queue answers with its review dialog.
 */
const { report } = defineProps<{ report: ReportEntry | null }>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{
	closeAutoFocus: [event: Event];
	/** Lists the reports about this member in the queue. */
	filterMember: [targetId: string];
	review: [mode: "action" | "dismiss"];
}>();

const { ts, tc } = useI18n();
const { timeLocale } = useAppLocale();
const { guildData } = useGuildData();

// How many other reports name the same member: one report is enough to read the total.
// Nothing is asked while the panel is closed.
const { total: memberTotal, status: memberStatus } = useReports({
	guildId: () => (open.value && report ? guildData.value?.id : undefined),
	limit: 1,
	targetId: () => report?.targetId,
});
const otherReports = computed(() =>
	memberStatus.value === "success" ? Math.max(0, memberTotal.value - 1) : 0,
);

const filedAt = computed(() =>
	report ? new Date(report.createdAt).toLocaleString(timeLocale.value) : "",
);

const messageUrl = computed(() =>
	report && guildData.value ? reportMessageUrl(guildData.value.id, report) : null,
);

const caseUrl = computed(() =>
	report?.caseId != null && guildData.value
		? `/guilds/${guildData.value.id}/cases/${report.caseId}`
		: null,
);

// What closed the report, in a line: the action, the case it opened, and when.
const outcome = computed(() => {
	if (!report || report.closedAt === null) {
		return null;
	}
	const closed = new Date(report.closedAt).toLocaleString(timeLocale.value);
	if (report.status === "Dismissed") {
		return ts("guild_settings.reports.queue.detail.dismissed", { date: closed });
	}
	const key =
		report.caseId === null
			? "guild_settings.reports.queue.detail.actioned"
			: "guild_settings.reports.queue.detail.actioned_case";
	return ts(key, { action: report.action ?? "", case: report.caseId ?? 0, date: closed });
});
</script>

<style scoped>
@reference "@/assets/css/main.css";

.report-detail {
	@apply grid grid-cols-2 gap-4 text-[0.8125rem];
}

.report-detail-wide {
	@apply col-span-2;
}

.report-detail dt {
	@apply mb-1 text-[0.6875rem] font-bold tracking-[0.06em] uppercase;
	color: var(--ui-text-muted);
}

.report-detail dd {
	@apply break-words whitespace-pre-wrap text-toned;
}

.report-member {
	@apply flex items-center gap-2 whitespace-normal;
}

.report-link {
	@apply font-semibold text-primary underline underline-offset-2;
}

.report-link:focus-visible {
	outline: 2px solid var(--color-primary);
	outline-offset: 2px;
}
</style>

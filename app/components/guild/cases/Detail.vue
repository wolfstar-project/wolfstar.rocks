<template>
	<div class="flex flex-col gap-5" data-sentry-mask>
		<template v-if="view === 'history'">
			<GuildCasesHistory :edits="detail?.edits ?? []" :status="status" />
		</template>

		<template v-else>
			<div class="flex flex-wrap items-center gap-2">
				<GuildLogsPill
					:tone="moderationCaseTone(entry)"
					:icon="moderationCaseTypeIcon(entry.typeName)"
				>
					{{ actionLabel }}
				</GuildLogsPill>
				<GuildLogsPill :tone="MODERATION_CASE_STATUS_TONE[entry.status]">
					{{ ts(MODERATION_CASE_STATUS_KEY[entry.status]) }}
				</GuildLogsPill>
				<GuildLogsPill v-if="entry.metadata.native" tone="neutral" :icon="NATIVE_CASE_ICON">
					{{ ts("guild_cases.source.native") }}
				</GuildLogsPill>
			</div>

			<dl class="case-fields">
				<div class="case-field">
					<dt class="console-label">{{ ts("guild_cases.dialog.case_number") }}</dt>
					<dd class="font-mono text-sm text-default">#{{ entry.caseNumber }}</dd>
				</div>

				<div class="case-field">
					<dt class="console-label">{{ ts("guild_cases.dialog.case_id") }}</dt>
					<dd class="font-mono text-sm text-default select-all">{{ entry.id }}</dd>
				</div>

				<div class="case-field">
					<dt class="console-label">{{ ts("guild_logs.case.user") }}</dt>
					<dd>
						<div class="case-member">
							<UAvatar v-bind="auditLogMemberAvatar(entry.targetMember)" size="sm" />
							<div class="min-w-0">
								<p class="truncate text-sm font-semibold text-highlighted">
									{{ targetName }}
								</p>
								<p class="font-mono text-xs text-muted">
									{{ entry.userId ?? "–" }}
								</p>
							</div>
						</div>
						<ManaButton
							v-if="entry.userId"
							variant="secondary"
							size="sm"
							icon="ic:round-filter-list"
							@click="emit('filterMember', entry.userId, targetName)"
						>
							{{ ts("guild_logs.case.show_member_cases") }}
						</ManaButton>
					</dd>
				</div>

				<div class="case-field">
					<dt class="console-label">{{ ts("guild_logs.case.moderator") }}</dt>
					<dd>
						<div class="case-member">
							<UAvatar
								v-bind="auditLogMemberAvatar(entry.moderatorMember)"
								size="sm"
							/>
							<div class="min-w-0">
								<p class="truncate text-sm font-semibold text-highlighted">
									{{ moderatorName }}
								</p>
								<p class="font-mono text-xs text-muted">{{ entry.moderatorId }}</p>
							</div>
						</div>
						<ManaButton
							variant="secondary"
							size="sm"
							icon="ic:round-filter-list"
							@click="emit('filterModerator', entry.moderatorId, moderatorName)"
						>
							{{ ts("guild_logs.case.show_moderator_cases") }}
						</ManaButton>
					</dd>
				</div>

				<div class="case-field">
					<dt class="console-label">{{ ts("guild_logs.case.created") }}</dt>
					<dd class="text-sm text-default">
						<time v-if="created" :datetime="entry.createdAt ?? undefined">
							{{ created.toLocaleString(timeLocale) }}
						</time>
						<template v-else>&ndash;</template>
					</dd>
				</div>

				<div class="case-field">
					<dt class="console-label">{{ ts("guild_logs.case.duration") }}</dt>
					<dd class="text-sm text-default">{{ durationLabel }}</dd>
				</div>

				<div v-if="expires" class="case-field">
					<dt class="console-label">
						{{ expired ? ts("guild_logs.case.ended") : ts("guild_logs.case.ends") }}
					</dt>
					<dd class="text-sm text-default">
						<time :datetime="expires.toISOString()">
							{{ expires.toLocaleString(timeLocale) }}
						</time>
					</dd>
				</div>

				<div v-if="closed" class="case-field">
					<dt class="console-label">{{ ts("guild_cases.dialog.closed") }}</dt>
					<dd class="text-sm text-default">
						<time :datetime="closed.toISOString()">
							{{ closed.toLocaleString(timeLocale) }}
						</time>
					</dd>
				</div>

				<div class="case-field case-field--wide">
					<dt class="console-label">{{ ts("guild_logs.case.reason") }}</dt>
					<dd class="case-text">
						{{ entry.reason ?? ts("guild_logs.no_reason") }}
					</dd>
				</div>

				<div v-if="detail?.closeReason" class="case-field case-field--wide">
					<dt class="console-label">{{ ts("guild_cases.dialog.close_reason") }}</dt>
					<dd class="case-text">{{ detail.closeReason }}</dd>
				</div>

				<div v-if="detail?.staffNote" class="case-field case-field--wide">
					<dt class="console-label">{{ ts("guild_cases.dialog.staff_note") }}</dt>
					<dd class="case-text">{{ detail.staffNote }}</dd>
					<dd class="text-xs text-muted">
						{{ ts("guild_cases.dialog.staff_note_hint") }}
					</dd>
				</div>

				<div v-if="detail?.proof" class="case-field case-field--wide">
					<dt class="console-label">{{ ts("guild_cases.dialog.proof") }}</dt>
					<dd>
						<img
							v-if="proofIsImage && detail.proof.url"
							:src="detail.proof.url"
							:alt="detail.proof.filename ?? ts('guild_cases.dialog.proof')"
							class="case-proof"
							loading="lazy"
						/>
						<ManaButton
							v-else-if="detail.proof.url"
							variant="secondary"
							size="sm"
							:to="detail.proof.url"
							target="_blank"
							rel="noopener noreferrer"
							external
							icon="ic:round-attach-file"
						>
							{{ detail.proof.filename ?? ts("guild_cases.dialog.open_proof") }}
							<span class="sr-only">{{ ts("a11y.opens_new_tab") }}</span>
						</ManaButton>
						<p v-else class="text-sm text-muted">
							{{ ts("guild_cases.dialog.proof_gone") }}
						</p>
					</dd>
				</div>

				<div v-if="roles.length > 0" class="case-field case-field--wide">
					<dt class="console-label">
						{{
							entry.extra?.kind === "roles"
								? ts("guild_logs.case.roles_had")
								: ts("guild_logs.case.role")
						}}
					</dt>
					<dd>
						<ul class="flex flex-wrap gap-1.5">
							<li v-for="role in roles" :key="role.id" class="case-role">
								<template v-if="role.name">@{{ role.name }}</template>
								<template v-else>
									{{ ts("guild_logs.case.unknown_role") }}
									<span class="font-mono text-muted">{{ role.id }}</span>
								</template>
							</li>
						</ul>
					</dd>
				</div>

				<div v-if="entry.extra?.kind === 'nickname'" class="case-field">
					<dt class="console-label">{{ ts("guild_logs.case.previous_nickname") }}</dt>
					<dd class="text-sm text-default">
						{{ entry.extra.previous ?? ts("guild_logs.case.no_nickname") }}
					</dd>
				</div>

				<div v-if="messageUrl" class="case-field">
					<dt class="console-label">{{ ts("guild_logs.case.message") }}</dt>
					<dd>
						<ManaButton
							variant="secondary"
							:to="messageUrl"
							target="_blank"
							rel="noopener noreferrer"
							external
							size="sm"
							icon="ic:round-open-in-new"
							icon-position="end"
						>
							{{ ts("guild_logs.case.open_message") }}
							<span class="sr-only">{{ ts("a11y.opens_new_tab") }}</span>
						</ManaButton>
					</dd>
				</div>
			</dl>

			<p v-if="status === 'pending' && !detail" class="text-xs text-muted" role="status">
				{{ ts("guild_cases.dialog.loading_details") }}
			</p>
			<p v-else-if="status === 'error'" class="text-xs text-error" role="alert">
				{{ ts("guild_cases.dialog.details_failed") }}
			</p>
		</template>
	</div>
</template>

<script setup lang="ts">
import type { ModerationLogEntry } from "#shared/types/moderation-log";

const { entry, detail, status, view } = defineProps<{
	/** The case as the list has it, shown while the rest is on its way. */
	entry: ModerationLogEntry;
	/** What the list leaves out: the note, the proof, why it was closed and its history. */
	detail: ModerationCaseDetail | null;
	status: "idle" | "pending" | "success" | "error";
	view: "details" | "history";
}>();

const emit = defineEmits<{
	filterMember: [userId: string, name: string];
	filterModerator: [moderatorId: string, name: string];
}>();

const { ts } = useI18n();
const { timeLocale } = useAppLocale();
const { guildData } = useGuildData();

function memberName(member: ModerationLogEntry["targetMember"]): string {
	return member ? auditLogMemberName(member) : ts("guild_logs.unknown");
}

const targetName = computed(() => memberName(entry.targetMember));
const moderatorName = computed(() => memberName(entry.moderatorMember));

const actionLabel = computed(() => {
	const key = moderationCaseTypeKey(entry.typeName);
	const name = key ? ts(key) : ts("guild_logs.unknown");
	return entry.metadata.undo ? ts("guild_logs.undo_action", { action: name }) : name;
});

const created = computed(() => (entry.createdAt ? new Date(entry.createdAt) : null));
const expires = computed(() => moderationCaseExpiresAt(entry.createdAt, entry.duration));
const expired = computed(() => (expires.value ? expires.value.getTime() < Date.now() : false));
const closed = computed(() => (detail?.closedAt ? new Date(detail.closedAt) : null));

const durationLabel = computed(() => {
	const duration = moderationCaseDuration(entry);
	if (duration.kind === "timed") return duration.label;
	return duration.kind === "permanent" ? ts("guild_logs.permanent") : "–";
});

// The guild's roles are already loaded with the dashboard; a role deleted
// since the case was opened keeps its id and is named as unknown.
const roles = computed(() => {
	const { extra } = entry;
	let ids: string[] = [];
	if (extra?.kind === "roles") ids = extra.roleIds;
	else if (extra?.kind === "role") ids = [extra.roleId];
	const known = new Map((guildData.value?.roles ?? []).map((role) => [role.id, role.name]));
	return ids.map((id) => ({ id, name: known.get(id) ?? null }));
});

const messageUrl = computed(() =>
	entry.message ? discordMessageUrl(entry.guildId, entry.message) : null,
);

const proofIsImage = computed(() => detail?.proof?.contentType?.startsWith("image/") ?? false);
</script>

<style scoped>
@reference "@/assets/css/main.css";

.case-fields {
	@apply grid grid-cols-1 gap-4 sm:grid-cols-2;
}

.case-field {
	@apply flex min-w-0 flex-col gap-1.5;
}

.case-field--wide {
	@apply sm:col-span-2;
}

.case-field dd {
	@apply m-0 flex flex-col items-start gap-1;
}

.case-text {
	@apply text-sm leading-[1.55] wrap-break-word whitespace-pre-line text-default;
}

.case-member {
	@apply flex min-w-0 items-center gap-2.5;
}

.case-role {
	@apply rounded-[4px] border border-default px-2 py-0.5 text-[0.8125rem] text-default;
}

.case-proof {
	@apply max-h-72 max-w-full rounded-[6px] border border-default object-contain;
}
</style>

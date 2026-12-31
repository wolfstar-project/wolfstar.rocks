<template>
	<div class="flex flex-col gap-3">
		<p
			v-if="status === 'pending' && edits.length === 0"
			class="text-sm text-muted"
			role="status"
		>
			{{ ts("guild_cases.history.loading") }}
		</p>
		<p v-else-if="edits.length === 0" class="text-sm text-muted">
			{{ ts("guild_cases.history.empty") }}
		</p>

		<ol v-else class="flex flex-col gap-3" :aria-label="ts('guild_cases.history.title')">
			<li v-for="edit in edits" :key="edit.id" class="history-entry">
				<div class="flex min-w-0 items-center gap-2.5">
					<UAvatar v-bind="auditLogMemberAvatar(edit.moderatorMember)" size="xs" />
					<span class="truncate text-sm font-semibold text-highlighted">
						{{
							edit.moderatorMember
								? auditLogMemberName(edit.moderatorMember)
								: ts("guild_logs.unknown")
						}}
					</span>
					<span class="grow"></span>
					<time
						v-if="edit.createdAt"
						class="text-xs whitespace-nowrap text-muted tabular-nums"
						:datetime="edit.createdAt"
					>
						{{ new Date(edit.createdAt).toLocaleString(timeLocale) }}
					</time>
				</div>
				<ul class="flex flex-col gap-1.5">
					<li v-for="change in edit.changes" :key="change.field" class="history-change">
						<span class="console-label">{{
							ts(MODERATION_CASE_CHANGE_KEY[change.field])
						}}</span>
						<span class="history-value">
							<span class="history-before">{{
								changeValue(change.field, change.before)
							}}</span>
							<UIcon
								name="ic:round-arrow-forward"
								class="size-3.5 shrink-0 text-muted"
								aria-hidden="true"
							/>
							<span>{{ changeValue(change.field, change.after) }}</span>
						</span>
					</li>
				</ul>
			</li>
		</ol>
	</div>
</template>

<script setup lang="ts">
import type {
	ModerationCaseChangeField,
	ModerationCaseEditEntry,
} from "#shared/types/moderation-log";

defineProps<{
	/** The edits of the case, the latest first. */
	edits: ModerationCaseEditEntry[];
	status: "idle" | "pending" | "success" | "error";
}>();

const { ts } = useI18n();
const { timeLocale } = useAppLocale();

/**
 * A change holds texts, as the bot wrote them: a duration is its
 * milliseconds, a status `open` or `closed`, a proof the link of its message.
 */
function changeValue(field: ModerationCaseChangeField, value: string | null): string {
	if (value === null || value === "") return ts("guild_cases.history.none");
	if (field === "duration") {
		const milliseconds = Number(value);
		return Number.isFinite(milliseconds) && milliseconds > 0
			? formatCompactDuration(milliseconds)
			: ts("guild_cases.history.none");
	}
	if (field === "status") {
		return value === "closed"
			? ts("guild_cases.history.status_closed")
			: ts("guild_cases.history.status_open");
	}
	if (field === "proof") return ts("guild_cases.history.proof_message");
	return value;
}
</script>

<style scoped>
@reference "@/assets/css/main.css";

.history-entry {
	@apply flex flex-col gap-2 rounded-[8px] border border-(--console-border) p-3;
}

.history-change {
	@apply flex flex-col gap-0.5 text-[0.8125rem];
}

.history-value {
	@apply flex min-w-0 flex-wrap items-center gap-1.5 wrap-break-word text-default;
}

.history-before {
	@apply text-muted line-through;
}
</style>

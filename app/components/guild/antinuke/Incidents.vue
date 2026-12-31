<template>
	<section class="console-card" data-sentry-mask :aria-labelledby="headingId">
		<div class="an-heading">
			<h2 :id="headingId">{{ ts("guild_settings.antinuke.incidents.title") }}</h2>
			<span class="an-heading-rule" aria-hidden="true"></span>
			<ManaButton
				variant="icon-only"
				size="xs"
				:loading="status === 'pending'"
				:aria-label="ts('guild_settings.antinuke.incidents.refresh')"
				icon="ic:round-refresh"
				@click="refresh()"
			/>
		</div>
		<p class="mt-1.5 text-[0.8125rem] leading-normal text-muted">
			{{ ts("guild_settings.antinuke.incidents.help", { days: ANTI_NUKE_INCIDENT_DAYS }) }}
		</p>

		<div v-if="isLoading" class="mt-3 flex flex-col gap-3">
			<USkeleton v-for="n in 2" :key="n" class="h-20 w-full rounded-lg" />
		</div>

		<div v-else-if="hasFailed" class="mt-3 flex flex-col items-start gap-2" role="alert">
			<p class="text-[0.8125rem] text-toned">
				{{ ts("guild_settings.antinuke.incidents.load_failed") }}
			</p>
			<ManaButton variant="secondary" size="sm" @click="refresh()">
				{{ ts("guild_settings.antinuke.retry") }}
			</ManaButton>
		</div>

		<p v-else-if="rows.length === 0" class="mt-2.5 text-[0.8125rem] leading-normal text-muted">
			{{ ts("guild_settings.antinuke.incidents.empty") }}
		</p>

		<ul v-else :aria-label="ts('guild_settings.antinuke.incidents.list_aria')">
			<li v-for="row in rows" :key="row.incident.id" class="an-row">
				<div class="flex flex-wrap items-center gap-2.5">
					<UAvatar
						:src="row.executor.avatarUrl ?? undefined"
						:alt="row.executor.name"
						size="sm"
						class="shrink-0"
						aria-hidden="true"
					/>
					<span class="text-sm font-semibold">{{ row.executor.name }}</span>
					<GuildLogsPill tone="neutral">{{ row.category }}</GuildLogsPill>
					<span class="hidden flex-1 @lg:block"></span>
					<span class="flex items-center gap-2.5">
						<GuildLogsPill :tone="row.outcomeTone">{{ row.outcome }}</GuildLogsPill>
						<time
							class="text-xs whitespace-nowrap text-muted tabular-nums"
							:datetime="row.datetime"
							:title="row.fullDate"
						>
							{{ row.at }}
						</time>
					</span>
				</div>

				<p class="an-row-indent text-[0.8125rem] leading-normal text-toned">
					{{ row.summary }}
				</p>
				<p
					v-if="row.incident.detail"
					class="an-row-indent text-[0.8125rem] leading-normal text-muted"
				>
					<!-- The bot's own words, but plain text all the same. -->
					{{ row.incident.detail }}
				</p>
				<p class="an-row-indent text-xs text-muted">{{ row.status }}</p>

				<details v-if="row.incident.entries.length > 0" class="an-row-indent an-details">
					<summary>
						{{
							tc(
								"guild_settings.antinuke.incidents.show_entries",
								row.incident.actionCount,
							)
						}}
					</summary>
					<ul class="mt-2 flex flex-col gap-1">
						<li
							v-for="entry in row.incident.entries"
							:key="entry.id"
							class="flex flex-wrap items-baseline gap-x-2 text-xs"
						>
							<span class="font-semibold text-highlighted">{{
								actionLabel(entry.action)
							}}</span>
							<!-- A name an attacker chose: interpolated as text, never as markup. -->
							<span v-if="entry.targetName" class="break-all text-toned">
								{{ entry.targetName }}
							</span>
							<span v-else-if="entry.targetId" class="font-mono text-muted">
								{{ entry.targetId }}
							</span>
						</li>
					</ul>
					<p
						v-if="row.incident.actionCount > row.incident.entries.length"
						class="mt-1.5 text-xs text-muted"
					>
						{{
							ts("guild_settings.antinuke.incidents.more_actions", {
								count: row.incident.actionCount - row.incident.entries.length,
							})
						}}
					</p>
				</details>
			</li>
		</ul>

		<div v-if="hasMore" class="mt-3 flex flex-col items-center gap-2">
			<p v-if="loadMoreFailed" class="text-[0.8125rem] text-error" role="alert">
				{{ ts("guild_settings.antinuke.incidents.load_more_failed") }}
			</p>
			<ManaButton variant="secondary" size="sm" :loading="loadingMore" @click="loadMore()">
				{{
					loadMoreFailed
						? ts("guild_settings.antinuke.incidents.load_more_retry")
						: ts("guild_settings.antinuke.incidents.load_more")
				}}
			</ManaButton>
		</div>

		<p class="mt-3 flex items-start gap-1.5 text-xs leading-snug text-muted">
			<UIcon name="lucide:info" class="mt-px size-3.5 shrink-0" aria-hidden="true" />
			<span>{{ ts("guild_settings.antinuke.incidents.discord_note") }}</span>
		</p>
	</section>
</template>

<script setup lang="ts">
import type { AntiNukeIncidentView } from "#shared/utils/anti-nuke";

/**
 * The incidents the Anti-Nuke recorded, newest first. Read only: the bot's
 * buttons in Discord return the roles or dismiss an incident, so this page
 * only shows how each one stands.
 */
const { ts, tc } = useI18n();
const { timeLocale } = useAppLocale();
const { activeGuildId } = useActiveGuild();
const {
	error,
	hasMore,
	incidents,
	loadMore,
	loadMoreFailed,
	loadingMore,
	members,
	refresh,
	status,
} = useAntiNukeIncidents(activeGuildId);

const headingId = useId();

const isLoading = computed(
	() => (status.value === "idle" || status.value === "pending") && incidents.value.length === 0,
);
const hasFailed = computed(() => !!error.value && incidents.value.length === 0);

function actionLabel(action: number): string {
	const key = ANTI_NUKE_ACTION_KEYS[action];
	return key ? ts(key) : ts("guild_settings.antinuke.actions.unknown", { code: action });
}

function memberName(id: string): string {
	// A member who left or was banned is no longer found; the ID still names them.
	return (
		members.value[id]?.displayName ??
		ts("guild_settings.antinuke.incidents.unknown_member", { id })
	);
}

function incidentSummary(incident: AntiNukeIncidentView): string {
	const count = tc("guild_settings.antinuke.incidents.actions", incident.actionCount);
	return incident.punishment
		? ts("guild_settings.antinuke.incidents.summary_punished", {
				count,
				punishment: ts(ANTI_NUKE_PUNISHMENT_KEYS[incident.punishment]),
			})
		: ts("guild_settings.antinuke.incidents.summary", { count });
}

function incidentStatus(incident: AntiNukeIncidentView): string {
	if (isAntiNukeIncidentOpen(incident)) return ts("guild_settings.antinuke.incidents.open");
	const name = incident.resolvedBy ? memberName(incident.resolvedBy) : null;
	if (incident.resolution === "RolesReturned") {
		return name
			? ts("guild_settings.antinuke.incidents.roles_returned_by", { name })
			: ts("guild_settings.antinuke.incidents.roles_returned");
	}
	return name
		? ts("guild_settings.antinuke.incidents.dismissed_by", { name })
		: ts("guild_settings.antinuke.incidents.dismissed");
}

const rows = computed(() => {
	const now = new Date();
	return incidents.value.map((incident) => {
		const created = new Date(incident.createdAt);
		const executor = members.value[incident.executorId];
		return {
			at: formatActivityTime(created, now, timeLocale.value),
			category: ts(ANTI_NUKE_CATEGORY_LABEL_KEYS[incident.category]),
			datetime: created.toISOString(),
			executor: {
				avatarUrl: executor?.avatarUrl ?? null,
				name: memberName(incident.executorId),
			},
			fullDate: created.toLocaleString(timeLocale.value),
			incident,
			outcome: ts(ANTI_NUKE_OUTCOME_KEYS[incident.outcome]),
			outcomeTone: ANTI_NUKE_OUTCOME_TONES[incident.outcome],
			status: incidentStatus(incident),
			summary: incidentSummary(incident),
		};
	});
});
</script>

<style scoped>
@reference "@/assets/css/main.css";

.an-heading {
	@apply flex items-center gap-3;
}

.an-heading h2 {
	@apply text-[1.0625rem] font-semibold whitespace-nowrap;
}

.an-heading-rule {
	@apply h-px flex-1;
	background-color: var(--console-border);
}

.an-row {
	@apply flex flex-col gap-2 py-3.5;
	border-top: 1px solid var(--home-border-subtle);
}

/* Lined up under the name, past the avatar; flush on a phone. */
.an-row-indent {
	@apply @lg:pl-9.5;
}

.an-details summary {
	@apply cursor-pointer text-[0.8125rem] font-semibold text-toned;
}

.an-details summary:focus-visible {
	outline: 2px solid var(--color-primary);
	outline-offset: 2px;
}
</style>

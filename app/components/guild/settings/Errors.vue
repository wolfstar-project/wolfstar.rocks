<template>
	<DashboardPageHeader
		:title="ts('guild_settings.errors.title')"
		:description="ts('guild_settings.errors.description', { days: GUILD_ERROR_RETENTION_DAYS })"
	>
		<div class="flex items-center gap-2">
			<ManaButton
				variant="icon-only"
				size="sm"
				:loading="status === 'pending'"
				:aria-label="ts('guild_settings.errors.refresh')"
				icon="ic:round-refresh"
				@click="refresh()"
			/>
			<ManaButton
				v-if="entries.length > 0"
				variant="secondary"
				size="sm"
				:loading="clearing"
				@click="clearAll()"
			>
				{{ ts("guild_settings.errors.clear") }}
			</ManaButton>
		</div>
	</DashboardPageHeader>

	<div
		v-if="isLoading"
		class="flex flex-col gap-3"
		role="status"
		:aria-label="ts('guild_settings.errors.loading_aria')"
	>
		<USkeleton v-for="n in 3" :key="n" class="h-24 w-full rounded-lg" />
	</div>

	<div
		v-else-if="hasFailed"
		class="console-card flex flex-col items-center gap-3 py-10 text-center"
		role="alert"
	>
		<UIcon name="heroicons:exclamation-triangle" class="size-8 text-error" aria-hidden="true" />
		<p class="text-toned">{{ ts("guild_settings.errors.load_failed") }}</p>
		<ManaButton variant="secondary" @click="refresh()">
			{{ ts("guild_settings.errors.retry") }}
		</ManaButton>
	</div>

	<div
		v-else-if="rows.length === 0"
		class="console-card flex flex-col items-center gap-2 py-10 text-center"
	>
		<UIcon name="ic:round-check-circle" class="size-8 text-success" aria-hidden="true" />
		<h2 class="text-[1.0625rem] font-semibold">
			{{ ts("guild_settings.errors.empty_title") }}
		</h2>
		<p class="max-w-prose text-[0.8125rem] text-muted">
			{{ ts("guild_settings.errors.empty", { days: GUILD_ERROR_RETENTION_DAYS }) }}
		</p>
	</div>

	<ul v-else class="flex flex-col gap-3" :aria-label="ts('guild_settings.errors.list_aria')">
		<li v-for="row in rows" :key="row.id" class="console-card flex flex-col gap-2">
			<div class="flex flex-wrap items-center gap-2.5">
				<UIcon
					name="ic:round-error-outline"
					class="size-5 shrink-0 text-error"
					aria-hidden="true"
				/>
				<h2 class="min-w-0 flex-1 text-sm font-semibold">{{ row.words.title }}</h2>
				<GuildLogsPill tone="neutral">{{ row.count }}</GuildLogsPill>
				<time
					class="text-xs whitespace-nowrap text-muted tabular-nums"
					:datetime="row.datetime"
					:title="row.fullDate"
				>
					{{ row.at }}
				</time>
			</div>

			<p class="text-[0.8125rem] leading-normal text-toned">{{ row.words.reason }}</p>
			<p class="flex items-start gap-1.5 text-[0.8125rem] leading-normal">
				<UIcon
					name="ic:round-build"
					class="mt-0.5 size-3.5 shrink-0 text-muted"
					aria-hidden="true"
				/>
				<span>{{ row.words.fix }}</span>
			</p>

			<div class="flex flex-wrap items-center gap-2">
				<ManaButton
					v-if="row.sectionLabel"
					variant="secondary"
					size="sm"
					@click="goToSection(row.words.section!)"
				>
					{{ ts("guild_settings.errors.open_section", { section: row.sectionLabel }) }}
				</ManaButton>
				<ManaButton
					variant="secondary"
					size="sm"
					:loading="removing.has(row.id)"
					:aria-label="
						ts('guild_settings.errors.remove_aria', { title: row.words.title })
					"
					@click="removeOne(row.id)"
				>
					{{ ts("guild_settings.errors.remove") }}
				</ManaButton>
			</div>
		</li>
	</ul>
</template>

<script setup lang="ts">
import type { GuildErrorText } from "~/utils/guild-errors";
import { GUILD_ERROR_RETENTION_DAYS } from "#shared/utils/guild-errors";

/**
 * The error log of the server: what the bot failed to do there in the last
 * 7 days, why, and how to fix it. A failure that was fixed is removed here;
 * the bot records it again if it happens again.
 */
const { ts, tc, has } = useI18n();
const { timeLocale, locale } = useAppLocale();
const { activeGuildId } = useActiveGuild();
const { goToSection } = useDashboardNavigation();
const { translateEntry } = useSettingsEntryI18n();
const names = useVerificationNames();
const toast = useToast();
const { clear, entries, error, refresh, remove, removing, status } = useGuildErrors(activeGuildId);

const isLoading = computed(
	() => (status.value === "idle" || status.value === "pending") && entries.value.length === 0,
);
const hasFailed = computed(() => !!error.value && entries.value.length === 0);

const text: GuildErrorText = {
	channel: names.channel,
	has,
	list: (items) =>
		new Intl.ListFormat(locale.value, { style: "long", type: "conjunction" }).format(items),
	setting: (key) => translateEntry({ key, name: humanizeKey(key) }, "name"),
	ts,
};

const rows = computed(() => {
	const now = new Date();
	return entries.value.map((entry) => {
		const last = new Date(entry.lastAt);
		const words = describeGuildError(entry, text);
		const item = words.section === null ? undefined : findDashboardNavItem(words.section);
		return {
			at: formatActivityTime(last, now, timeLocale.value),
			count: tc("guild_settings.errors.count", entry.count),
			datetime: last.toISOString(),
			fullDate: last.toLocaleString(timeLocale.value),
			id: entry.id,
			sectionLabel: item ? ts(item.labelKey) : null,
			words,
		};
	});
});

async function removeOne(id: string) {
	if (await remove(id)) {
		return;
	}
	toast.add({ color: "error", title: ts("guild_settings.errors.remove_failed") });
}

const clearing = ref(false);
async function clearAll() {
	clearing.value = true;
	try {
		if (await clear()) {
			return;
		}
		toast.add({ color: "error", title: ts("guild_settings.errors.clear_failed") });
	} finally {
		clearing.value = false;
	}
}
</script>

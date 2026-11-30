<template>
	<ManaText
		v-if="buildInfo"
		as="span"
		variant="body-xs/normal"
		color="text-muted"
		class="dashboard-build"
		tabular-numbers
	>
		<NuxtLink
			v-if="buildInfo.env === 'release'"
			:to="`${REPOSITORY_URL}/releases/tag/v${buildInfo.version}`"
			target="_blank"
			rel="noopener noreferrer"
			class="dashboard-build-link"
		>
			v{{ buildInfo.version }}
			<span class="sr-only">{{ ts("a11y.opens_new_tab") }}</span>
		</NuxtLink>
		<span v-else>v{{ buildInfo.version }}</span>
		<template v-if="hasCommit">
			<span aria-hidden="true">&middot;</span>
			<NuxtLink
				:to="`${REPOSITORY_URL}/commit/${buildInfo.commit}`"
				target="_blank"
				rel="noopener noreferrer"
				class="dashboard-build-link font-mono"
				:title="ts('dashboard.build_commit', { commit: buildInfo.shortCommit })"
			>
				{{ buildInfo.shortCommit }}
				<span class="sr-only">{{ ts("a11y.opens_new_tab") }}</span>
			</NuxtLink>
		</template>
	</ManaText>
</template>

<script setup lang="ts">
/** The build the dashboard runs: its version and the commit it was built from. */
const REPOSITORY_URL = "https://github.com/wolfstar-project/wolfstar.rocks";

const { ts } = useI18n();
const { buildInfo } = useAppConfig();

// Without git (a tarball build) the commit reads "unknown": only the version shows.
const hasCommit = computed(
	() =>
		buildInfo !== undefined &&
		buildInfo.commit !== "unknown" &&
		buildInfo.shortCommit !== "unknown" &&
		buildInfo.shortCommit !== "",
);
</script>

<style scoped>
@reference "@/assets/css/main.css";

.dashboard-build {
	@apply inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap;
}

.dashboard-build-link {
	@apply rounded-(--radius-xs);
	color: inherit;
}

.dashboard-build-link:hover {
	color: var(--text-default);
	text-decoration: underline;
}

.dashboard-build-link:focus-visible {
	outline: 2px solid var(--border-focus);
	outline-offset: 2px;
}
</style>

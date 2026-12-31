<template>
	<Section
		id="dashboard"
		labelled-by="home-dashboard-heading"
		scroll-margin
		spacing="none"
		class="py-28"
	>
		<div
			class="grid grid-cols-1 items-start gap-14 lg:grid-cols-[minmax(0,0.8fr)_minmax(28rem,1.2fr)] lg:gap-20"
		>
			<div class="lg:sticky lg:top-28">
				<h2
					id="home-dashboard-heading"
					class="text-4xl leading-[1.05] font-bold tracking-(--home-ls-tight) text-base-content md:text-5xl"
				>
					{{ ts("marketing.wolfstar.dashboard.title") }}
				</h2>
				<p class="mt-5 max-w-135 text-base leading-relaxed text-base-content/65">
					{{ ts("marketing.wolfstar.dashboard.subtitle") }}
				</p>
				<div class="mt-7 flex flex-col gap-3 sm:flex-row">
					<UButton
						to="/oauth/login"
						color="primary"
						size="lg"
						class="justify-center"
						icon="ic:round-discord"
					>
						{{ ts("marketing.wolfstar.dashboard.sign_in") }}
					</UButton>
					<UButton
						to="/commands"
						color="neutral"
						variant="outline"
						size="lg"
						class="justify-center"
					>
						{{ ts("marketing.wolfstar.dashboard.browse_commands") }}
					</UButton>
				</div>
			</div>

			<div class="dashboard-index border-t">
				<ul :aria-label="ts('marketing.wolfstar.dashboard.index_label')">
					<li class="dashboard-index-row">
						<h3>{{ ts("marketing.wolfstar.dashboard.row_1_title") }}</h3>
						<p>{{ ts("marketing.wolfstar.dashboard.row_1_body") }}</p>
					</li>
					<li class="dashboard-index-row">
						<h3>{{ ts("marketing.wolfstar.dashboard.row_2_title") }}</h3>
						<p>{{ ts("marketing.wolfstar.dashboard.row_2_body") }}</p>
					</li>
					<li class="dashboard-index-row">
						<h3>{{ ts("marketing.wolfstar.dashboard.row_3_title") }}</h3>
						<p>{{ ts("marketing.wolfstar.dashboard.row_3_body") }}</p>
					</li>
					<li class="dashboard-index-row">
						<h3>{{ ts("marketing.wolfstar.dashboard.row_4_title") }}</h3>
						<p>{{ ts("marketing.wolfstar.dashboard.row_4_body") }}</p>
					</li>
				</ul>
			</div>
		</div>
	</Section>
</template>

<script setup lang="ts">
const { ts } = useI18n();
</script>

<style scoped>
@reference "@/assets/css/main.css";

.dashboard-index {
	border-color: var(--home-border-subtle);
}

.dashboard-index-row {
	@apply border-b py-7;
	border-color: var(--home-border-subtle);
}

.dashboard-index-row h3 {
	@apply text-lg font-semibold text-base-content;
}

.dashboard-index-row p {
	@apply mt-1.5 text-base leading-relaxed text-base-content/60;
}
</style>

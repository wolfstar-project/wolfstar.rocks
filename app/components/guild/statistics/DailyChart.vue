<template>
	<section class="console-card flex flex-col" :aria-labelledby="headingId">
		<div class="mb-4.5 flex items-baseline justify-between gap-3">
			<h3 :id="headingId" class="text-base font-semibold">{{ title }}</h3>
			<span class="font-mono text-xs text-muted tabular-nums">{{ total }}</span>
		</div>
		<div class="mt-auto">
			<!-- The bars are one image to a screen reader; the table below holds every day. -->
			<UChart
				type="bar"
				class="daily-chart"
				:definition="definition"
				:height="height"
				:tooltip="false"
				:aria-label="summary"
			/>
			<table class="sr-only">
				<caption>
					{{ title }}
				</caption>
				<thead>
					<tr>
						<th scope="col">{{ dayHeader }}</th>
						<th scope="col">{{ countHeader }}</th>
					</tr>
				</thead>
				<tbody>
					<tr v-for="day in days" :key="day.key">
						<th scope="row">{{ day.label }}</th>
						<td>{{ formatCount(day.count) }}</td>
					</tr>
				</tbody>
			</table>
		</div>
	</section>
</template>

<script setup lang="ts">
import type { ActivityDay } from "~/utils/activity-chart";

const { days, values, formatCount } = defineProps<{
	title: string;
	/** The count of the window, with its noun: "12 cases". */
	total: string;
	/** The chart's accessible name: what it shows and its busiest day. */
	summary: string;
	dayHeader: string;
	countHeader: string;
	days: Array<ActivityDay>;
	/** Whether each bar carries its count, which only a week has room for. */
	values: boolean;
	formatCount: (value: number) => string;
}>();

const headingId = useId();

const definition = computed(() => activityChart(days, formatCount, { values }));

// The overview's plot at each width: phone, foldable, tablet, desktop.
const height = computed(() => {
	if (breakpoints.smaller("sm").value) {
		return 120;
	}
	if (breakpoints.smaller("md").value) {
		return 130;
	}
	if (breakpoints.smaller("lg").value) {
		return 160;
	}
	return 180;
});
</script>

<style scoped>
@reference "@/assets/css/main.css";

.daily-chart :deep(text) {
	font-family: var(--font-mono);
	font-size: 0.6875rem;
}
</style>

<template>
	<!--
		A section that throws while it renders, on the server or in the browser, shows
		a notice in its own place and leaves the rest of the page standing. `retry-on-client`
		serves the notice in the HTML, then tries the real content again once mounted, for
		a section that only fails without a browser.
	-->
	<NuxtErrorBoundary retry-on-client>
		<slot />

		<template #error="{ clearBoundaryError }">
			<component :is="contained ? Container : 'div'" :class="{ 'py-8': contained }">
				<UAlert
					color="neutral"
					variant="subtle"
					icon="ph:warning-circle-bold"
					:title="ts('errors.section_unavailable')"
					:description="ts('errors.section_unavailable_description')"
					:actions="[
						{
							label: ts('common.retry'),
							color: 'neutral',
							variant: 'outline',
							onClick: clearBoundaryError,
						},
					]"
				/>
			</component>
		</template>
	</NuxtErrorBoundary>
</template>

<script setup lang="ts">
import Container from "~/components/Container.vue";

// A full-width page section sits in the page's container; a block inside an
// article's own column does not need a second one.
const { contained = true } = defineProps<{
	contained?: boolean;
}>();

const { ts } = useI18n();
</script>

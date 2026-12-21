<template>
	<UApp
		:toaster="{
			position: 'bottom-left',
		}"
	>
		<NuxtPwaManifest />
		<NuxtRouteAnnouncer />
		<!-- Kept in the same place as in app.vue: an error thrown while the app
		     hydrates renders this page over the server HTML of app.vue, and with
		     the indicator missing the layout took over the indicator's element,
		     which is transparent, so the error page showed blank. -->
		<NuxtLoadingIndicator color="bg-neutral" />
		<NuxtLayout>
			<ErrorPage :error />
		</NuxtLayout>
	</UApp>
</template>

<script setup lang="ts">
import type { NuxtError } from "nuxt/app";

const { error } = defineProps<{
	error: NuxtError;
}>();

// error.vue replaces the app root on fatal errors. Nuxt I18n Micro loads the
// whole locale as one global bundle in its own plugin, so the `errors` messages
// are already resolvable here — there is no per-route chunk left to await.
const { ts } = useI18n();

const statusCode = computed(() => resolveErrorStatus(error));
const isNotFound = computed(() => isNotFoundStatus(statusCode.value));
const isServerError = computed(() => isServerErrorStatus(statusCode.value));

const seoTitle = computed(() => {
	const label = isNotFound.value
		? ts("errors.not_found_title")
		: error.statusText || error.statusMessage || ts("errors.server_error_title");
	return `${statusCode.value} · ${label}`;
});

const seoDescription = computed(() => {
	if (isNotFound.value) {
		return ts("errors.not_found_description");
	}
	if (isServerError.value) {
		return ts("errors.server_error");
	}
	return ts("errors.generic_description");
});

useRobotsRule(robotBlockingPageProps);

useSeoMetadata({
	description: seoDescription,
	shouldOgImage: true,
	title: seoTitle,
});
</script>

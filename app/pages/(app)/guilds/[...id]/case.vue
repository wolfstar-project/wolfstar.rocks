<template>
	<div
		class="flex min-h-screen items-center justify-center"
		role="status"
		:aria-label="ts('dashboard.loading_aria')"
	>
		<UIcon name="heroicons:arrow-path" class="size-8 animate-spin text-primary" />
	</div>
</template>

<script setup lang="ts">
import { parseCaseReference } from "#shared/utils/case-reference";

/**
 * The link of a case, which the bot writes in the closed report and other
 * messages: it opens the case in the Cases tab of the Logs section of `/app`.
 */
definePageMeta({
	auth: "user",
	layout: false,
	path: "/guilds/:id/cases/:case",
	viewTransition: false,
});

const { ts } = useI18n();
const route = useRoute();
const { logsTab, pendingCase, selectGuild, setSection } = useActiveGuild();

if (import.meta.client) {
	const id = Array.isArray(route.params.id) ? route.params.id[0] : route.params.id;
	const reference = Array.isArray(route.params.case) ? route.params.case[0] : route.params.case;
	selectGuild(id ?? null);
	setSection("logs");
	logsTab.value = "cases";
	// A path that names no case still lands on the list.
	pendingCase.value = parseCaseReference(reference) ? (reference ?? null) : null;
	await navigateTo({ path: "/app" }, { replace: true });
}
</script>

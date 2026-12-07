<template>
	<template v-if="loggedIn">
		<DashboardLayout><slot /></DashboardLayout>
		<PreferencesDialog v-if="preferencesMounted" />
	</template>

	<OauthStatusPanel
		v-else
		:loading="!ready || pending"
		:title="ready ? 'Signed out of the Storybook demo' : 'Loading the Storybook demo'"
		tone="info"
	>
		<template #description>
			<p>This preview uses a simulated account and never connects to Discord.</p>
			<p v-if="failed" role="alert">Could not restore the demo session. Try again.</p>
		</template>
		<template v-if="ready" #actions>
			<UButton :loading="pending" @click="resume">Sign in to demo</UButton>
		</template>
	</OauthStatusPanel>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import PreferencesDialog from "~/components/app/PreferencesDialog.vue";
import DashboardLayout from "~/layouts/dashboard.vue";
import { dashboardGuildId } from "./mocks/dashboard";

const { fetchSession, loggedIn, ready } = useUserSession();
const { selectGuild } = useActiveGuild();
const { isOpen } = usePreferencesDialog();
const preferencesMounted = ref(false);
const pending = ref(false);
const failed = ref(false);

watch(
	loggedIn,
	(active) => {
		if (active) {
			selectGuild(dashboardGuildId);
			return;
		}
		selectGuild(null);
		isOpen.value = false;
		preferencesMounted.value = false;
	},
	{ immediate: true },
);

watch(isOpen, (open) => {
	if (open) preferencesMounted.value = true;
});

async function resume() {
	pending.value = true;
	failed.value = false;
	try {
		const response = await fetch("/api/storybook/session", { method: "POST" });
		if (!response.ok) {
			failed.value = true;
			return;
		}
		await fetchSession({ force: true });
		failed.value = !loggedIn.value;
	} catch {
		failed.value = true;
	} finally {
		pending.value = false;
	}
}
</script>

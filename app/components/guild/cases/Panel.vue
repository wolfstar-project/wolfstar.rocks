<template>
	<DashboardPageHeader
		:title="ts('guild_cases.page_title')"
		:description="ts('guild_cases.page_subtitle')"
	/>

	<GuildCasesTable />
</template>

<script setup lang="ts">
const { ts } = useI18n();
</script>

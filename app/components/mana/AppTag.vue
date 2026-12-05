<template>
	<span class="botTag_feVUtO botTagRegular_feVUtO rem_feVUtO botTag_2i8Bfm botTagCozy_2i8Bfm">
		<span class="botText_feVUtO">{{ label }}</span>
	</span>
</template>

<script setup lang="ts">
/** Mana's `AppTag`: the APP tag beside a bot's name. */
const { label } = defineProps<{ label: string }>();
</script>

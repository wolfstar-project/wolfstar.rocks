<template>
	<!-- Single-line children: whitespace between tags would become text in the sentence. -->
	<span
		><template v-for="(part, index) in parts" :key="index"
			><Mention
				v-if="part._tag === 'channel'"
				as="span"
				variant="channel"
				class="audit-mention"
				>#{{ part.name }}</Mention
			><Mention
				v-else-if="part._tag === 'role'"
				as="span"
				variant="role"
				:color="part.color ?? undefined"
				class="audit-mention"
				>@{{ part.name }}</Mention
			><span v-else :class="'strong' in part && part.strong ? strongClass : undefined">{{
				part.text
			}}</span></template
		></span
	>
</template>

<script setup lang="ts">
import type { AuditActionPart, AuditValuePart } from "~/utils/audit-log";
import { Mention } from "~/components/ui/mention";

/**
 * A sentence or a value of the activity log: its words, and the channels and
 * roles of the server drawn as Discord draws a mention. The mentions are read
 * only, so they are neither focusable nor clickable.
 */
const { parts, strongClass } = defineProps<{
	parts: ReadonlyArray<AuditActionPart | AuditValuePart>;
	/** The class of the words that name what changed and its values. */
	strongClass?: string;
}>();
</script>

<style scoped>
/* The log's lines are 13px: the chip keeps the line's size instead of Discord's 14px. */
.audit-mention {
	min-height: 0;
	font-size: inherit;
	line-height: inherit;
}
</style>

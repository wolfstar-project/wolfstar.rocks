<template>
	<!-- A container, so a narrow message can shrink the accessory and keep room for the text. -->
	<Section class="@container flex-wrap">
		<SectionContent class="flex-[1_1_8rem]"><slot></slot></SectionContent>
		<SectionAccessory v-if="$slots.accessory">
			<slot name="accessory"></slot>
		</SectionAccessory>
	</Section>
</template>

<script lang="ts">
import type { VNode } from "vue";

interface SectionSlots {
	/** The text displays, one to three. */
	default?(props?: Record<string, never>): VNode[];
	/** A thumbnail or a button, beside the text. */
	accessory?(props?: Record<string, never>): VNode[];
}
</script>

<script setup lang="ts">
import { Section, SectionAccessory, SectionContent } from "~/components/ui/section";

defineSlots<SectionSlots>();
</script>

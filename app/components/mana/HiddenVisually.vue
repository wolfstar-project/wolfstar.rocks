<template>
	<component
		:is="as"
		:class="showOnFocus ? 'mana-hidden-visually--show-on-focus' : 'mana-hidden-visually'"
	>
		<slot></slot>
	</component>
</template>

<script setup lang="ts">
/** Mana's `HiddenVisually`: read by assistive technology, not drawn. */
const { as = "span", showOnFocus = false } = defineProps<{
	as?: string;
	showOnFocus?: boolean;
}>();
</script>

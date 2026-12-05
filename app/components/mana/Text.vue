<template>
	<component
		:is="as"
		:data-text-variant="variant"
		:class="[
			manaTextClass(variant),
			{
				'mana-text-default-color': color === undefined,
				'mana-text-tabular': tabularNumbers,
				'mana-text-clamp-1': lineClamp === 1,
				'mana-text-clamp-multi': lineClamp !== undefined && lineClamp > 1,
			},
		]"
		:style="inlineStyle"
	>
		<slot></slot>
	</component>
</template>

<script setup lang="ts">
import type { ManaTextVariant } from "~/utils/mana";
import { resolveColorCss } from "discord-mana-ui/tokens";

/** Mana's `Text`: one typography variant, and a colour token such as `text-subtle`. */
const {
	as = "div",
	variant = "body-md/normal",
	color,
	lineClamp,
	tabularNumbers = false,
} = defineProps<{
	as?: string;
	variant?: ManaTextVariant;
	/** A Mana colour token (`text-strong`, `text-feedback-critical`, …) or `currentColor`. */
	color?: string;
	lineClamp?: number;
	tabularNumbers?: boolean;
}>();

const inlineStyle = computed(() => {
	const style: Record<string, string> = {};
	if (color !== undefined)
		style.color = color === "currentColor" ? color : resolveColorCss(color);
	if (lineClamp !== undefined && lineClamp > 1) {
		style["-webkit-line-clamp"] = String(lineClamp);
		style["line-clamp"] = String(lineClamp);
	}
	return style;
});
</script>

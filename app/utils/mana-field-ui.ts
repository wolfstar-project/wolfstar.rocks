/**
 * Mana's field colours for Nuxt UI's number field and select: the input
 * background, border and text tokens of the Mana theme, and its neutral
 * steppers. Spread into `:ui` (`base` is the field, `increment` and
 * `decrement` the number field's buttons).
 */
export const MANA_FIELD_UI = {
	base: "bg-(color:--input-background-default) text-(color:--input-text-default) ring-(color:--input-border-default) hover:ring-(color:--input-border-hover) focus-visible:ring-(color:--input-border-active)",
	increment: "text-toned",
	decrement: "text-toned",
} as const;

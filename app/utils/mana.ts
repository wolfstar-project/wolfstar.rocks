import { variantToSlug, type TextVariant } from "discord-mana-ui/tokens";

export type { TextVariant as ManaTextVariant };

/** The class Mana's stylesheet gives a typography variant, `body-md/normal` → `mana-text-body-md-normal`. */
export function manaTextClass(variant: TextVariant): string {
	return `mana-text-${variantToSlug(variant)}`;
}

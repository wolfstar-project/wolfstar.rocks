import { variantToSlug, type TextVariant } from "discord-mana-ui/tokens";

export type { TextVariant as ManaTextVariant };

/** The class Mana's stylesheet gives a typography variant, `body-md/normal` → `mana-text-body-md-normal`. */
export function manaTextClass(variant: TextVariant): string {
	return `mana-text-${variantToSlug(variant)}`;
}

/** An entry of Mana's `AppSidebar`: a button with an Iconify icon. */
interface ManaSidebarItem {
	id: string;
	label: string;
	icon?: string | undefined;
	disabled?: boolean | undefined;
	variant?: "default" | "destructive" | undefined;
}

/** A group of `AppSidebar` entries under an optional label; it can fold away. */
export interface ManaSidebarGroup<Item extends ManaSidebarItem = ManaSidebarItem> {
	id: string;
	label?: string | undefined;
	collapsible?: boolean | undefined;
	defaultCollapsed?: boolean | undefined;
	/** Stays at the top of the sidebar while the groups below it scroll. */
	fixed?: boolean | undefined;
	items: readonly Item[];
}

/** An option of Mana's `Select`, with an optional Iconify icon. */
export interface ManaSelectOption<Value> {
	value: Value;
	label: string;
	description?: string | undefined;
	icon?: string | undefined;
	disabled?: boolean | undefined;
}

/** The attributes `ManaMobileChatInput` hands its field. Bind them with `v-bind`. */
export interface ManaChatInputAttributes {
	"placeholder": string;
	"aria-label": string;
	"role": "combobox" | undefined;
	"autocomplete": "off" | undefined;
	"aria-controls": string | undefined;
	"aria-expanded": boolean | undefined;
	"aria-activedescendant": string | undefined;
	"disabled": boolean;
	"spellcheck": false;
	/** Enter sends, Escape and the arrow keys reach their events. */
	"onKeydown": (event: KeyboardEvent) => void;
}

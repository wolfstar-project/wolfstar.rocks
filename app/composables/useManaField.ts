import type { InjectionKey } from "vue";

/** The ids and state a Mana `Field` hands to the control inside it. */
export interface ManaFieldContext {
	readonly controlId: string;
	readonly labelId?: string;
	readonly describedById?: string;
	readonly disabled?: boolean;
	readonly required?: boolean;
	readonly hasError?: boolean;
}

/** The props every Mana form control forwards to its `ManaField`. */
export interface ManaFieldProps {
	id?: string;
	label?: string;
	hideLabel?: boolean;
	required?: boolean;
	disabled?: boolean;
	description?: string;
	helperText?: string;
	errorMessage?: string;
	successMessage?: string;
	layout?: "vertical" | "horizontal" | "horizontal-responsive";
}

const MANA_FIELD_KEY: InjectionKey<ComputedRef<ManaFieldContext>> = Symbol("mana-field");

/** Hands the field's ids to the controls below it. */
export function provideManaField(context: ComputedRef<ManaFieldContext>) {
	provide(MANA_FIELD_KEY, context);
}

/** The nearest `ManaField`'s ids, or `undefined` outside one. */
export function useManaField(): ComputedRef<ManaFieldContext> | undefined {
	return inject(MANA_FIELD_KEY, undefined);
}

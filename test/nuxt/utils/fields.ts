/**
 * What a reader of the element sees, the text fields included. A combobox shows
 * its chosen label as the value of its input, and its empty label as the
 * input's placeholder while it has no value; neither is in `textContent`.
 */
export function visibleText(root: Element): string {
	const fields = Array.from(
		root.querySelectorAll<HTMLInputElement>("input:not([type='hidden'])"),
		(input) => input.value || input.placeholder,
	);
	return [root.textContent ?? "", ...fields].join(" ");
}

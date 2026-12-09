import type { VueWrapper } from "@vue/test-utils";
import type { AxeResults, RunOptions } from "axe-core";
import "axe-core";

// axe-core is a UMD module that exposes itself as window.axe in the browser
declare const axe: {
	run: (context: Element, options?: RunOptions) => Promise<AxeResults>;
};

/**
 * Shared axe-core options for isolated component audits.
 * Page-level and contrast rules are disabled because they require full-page
 * context (a single `main`, resolved theme variables) that isolated component
 * mounts don't provide; contrast is validated via full-page Lighthouse instead.
 */
const axeRunOptions: RunOptions = {
	resultTypes: ["violations"],
	rules: {
		"landmark-one-main": { enabled: false },
		"region": { enabled: false },
		"page-has-heading-one": { enabled: false },
		"landmark-no-duplicate-banner": { enabled: false },
		"landmark-no-duplicate-contentinfo": { enabled: false },
		"landmark-no-duplicate-main": { enabled: false },
		"color-contrast": { enabled: false },
	},
};

const RESPONSIVE_DISPLAY_CLASS =
	/^(?:[\w-]+:)*(?:block|contents|flex|flow-root|grid|inline|inline-block|inline-flex|inline-grid|list-item|table|table-cell|table-row)$/;

function showsAtBreakpoint(element: Element): boolean {
	return [...element.classList].some(
		(name) => name.includes(":") && RESPONSIVE_DISPLAY_CLASS.test(name),
	);
}

/**
 * Run an axe accessibility audit against a mounted component.
 * The element is cloned into a throwaway container appended to the document so
 * axe can traverse a stable subtree, which is removed once the audit resolves.
 *
 * Pass `include` for nodes outside the wrapper tree (e.g. Teleport targets).
 */
export async function runAxe(
	target: VueWrapper | Element,
	options?: { include?: Element[] },
): Promise<AxeResults> {
	const container = document.createElement("div");
	document.body.appendChild(container);
	container.appendChild((target instanceof Element ? target : target.element).cloneNode(true));
	for (const element of options?.include ?? []) {
		container.appendChild(element.cloneNode(true));
	}
	// happy-dom loads no stylesheet: drop what Tailwind's `hidden` utility hides
	// from everyone in the browser, or axe audits markup no one can reach. An
	// element that a breakpoint shows again (`hidden md:flex`) stays audited.
	for (const hidden of container.querySelectorAll(".hidden")) {
		if (!showsAtBreakpoint(hidden)) hidden.remove();
	}
	// An open modal hides the rest of the page with `aria-hidden` (marked by
	// `data-aria-hidden`) and traps focus in the dialog. Audit what the modal
	// leaves reachable: the page behind it is audited by the closed-state tests.
	for (const hiddenByModal of container.querySelectorAll("[data-aria-hidden]")) {
		hiddenByModal.remove();
	}

	try {
		return await axe.run(container, axeRunOptions);
	} finally {
		container.remove();
	}
}

// Import the real component so the runtime-compiled decorator template below
// resolves it. Runtime templates do not get Nuxt's build-time component
// auto-imports, so a bare `<UApp>` would render as an inert custom element
// (no TooltipProvider) instead of the Nuxt UI app root.
import { UApp } from "#components";
import { definePreview } from "@storybook-vue/nuxt";
import addonA11y from "@storybook/addon-a11y";
import addonDocs from "@storybook/addon-docs";
import addonThemes, { withThemeByDataAttribute } from "@storybook/addon-themes";
import addonMsw from "msw-storybook-addon";
import { fn } from "storybook/test";
import { handlers } from "~/storybook/mocks/handlers";
import wolfstarDark from "./theme";
import "./discord-chrome.css";

// Stub Nuxt composables that are not available in Storybook context
// @ts-expect-error - dynamic global name
globalThis.defineOgImage = fn();

export default definePreview({
	tags: ["autodocs"],
	parameters: {
		controls: {
			matchers: {
				color: /(background|color)$/i,
				date: /Date$/i,
			},
		},
		docs: {
			theme: wolfstarDark,
		},
	},
	beforeEach({ msw }) {
		msw.use(...handlers);
	},
	decorators: [
		// Nuxt UI components (tooltips, overlays, toasts) require the providers
		// that `<UApp>` installs. The real app wraps everything in `<UApp>` via
		// app.vue, but stories bypass it, so components like UTooltip throw
		// "Injection TooltipProviderContext not found". Wrap every story in
		// `<UApp>` (registered explicitly so the runtime template resolves it) to
		// supply that context.
		() => ({ components: { UApp }, template: "<UApp><story /></UApp>" }),
		withThemeByDataAttribute({
			themes: {
				Light: "light",
				Dark: "dark",
				Midnight: "midnight",
			},
			defaultTheme: "Dark",
			attributeName: "data-theme",
		}),
	],
	addons: [addonA11y(), addonDocs(), addonThemes(), addonMsw()],
});

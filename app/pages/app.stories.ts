import { expect, userEvent } from "storybook/test";
import DashboardPreview from "~/storybook/DashboardPreview.vue";
import { createDashboardHandlers } from "~/storybook/mocks/dashboard";
import preview from "../../.storybook/preview";
import AppPage from "./app.vue";

const meta = preview.meta({
	component: AppPage,
	title: "Pages/Dashboard/App",
	beforeEach({ msw }) {
		msw.use(...createDashboardHandlers());
	},
	decorators: [
		() => ({
			components: { DashboardPreview },
			template: "<DashboardPreview><story /></DashboardPreview>",
		}),
	],
	parameters: {
		layout: "fullscreen",
		nuxt: {
			route: "/app",
			// A mock sign-out should stay inside the preview instead of navigating to the site.
			runtimeConfig: { public: { auth: { redirects: { logout: "" } } } },
		},
	},
});

export const Default = meta.story({
	async play({ canvas }) {
		await expect(
			await canvas.findByRole("button", { name: "WolfStar Dev" }, { timeout: 15_000 }),
		).toBeInTheDocument();
		await expect(
			await canvas.findByRole("heading", { name: "General Settings" }, { timeout: 30_000 }),
		).toBeInTheDocument();
		await expect(await canvas.findByText("Preview Moderator")).toBeInTheDocument();
	},
});

export const AuthFlow = meta.story({
	parameters: { chromatic: { disableSnapshot: true } },
	async play({ canvas }) {
		await userEvent.click(
			await canvas.findByRole(
				"button",
				{ name: "Sign out", exact: true },
				{ timeout: 30_000 },
			),
		);
		await expect(await canvas.findByText("Signed out of the Storybook demo")).toBeVisible();
		await userEvent.click(await canvas.findByRole("button", { name: "Sign in to demo" }));
		await expect(await canvas.findByText("Preview Moderator", { exact: true })).toBeVisible();
	},
});

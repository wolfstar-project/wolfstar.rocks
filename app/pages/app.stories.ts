import { expect } from "storybook/test";
import { useActiveGuild } from "~/composables/useActiveGuild";
import DashboardLayout from "~/layouts/dashboard.vue";
import { createDashboardHandlers, dashboardGuildId } from "~/storybook/mocks/dashboard";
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
			components: { DashboardLayout },
			setup() {
				// Start at a known server, then let the real layout load its settings
				// from the story's mocked API, just as the live dashboard does.
				useActiveGuild().selectGuild(dashboardGuildId);
			},
			template: "<DashboardLayout><story /></DashboardLayout>",
		}),
	],
	parameters: {
		layout: "fullscreen",
		nuxt: {
			route: "/app",
		},
	},
});

export const Default = meta.story({
	async play({ canvas }) {
		await expect(
			await canvas.findByRole("button", { name: "WolfStar Dev" }, { timeout: 15_000 }),
		).toBeVisible();
		await expect(
			await canvas.findByRole("heading", { name: "Overview" }, { timeout: 15_000 }),
		).toBeVisible();
		await expect(await canvas.findByText("Preview Moderator")).toBeVisible();
	},
});

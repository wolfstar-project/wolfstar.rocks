import { http, HttpResponse } from "msw/http";
import { delay } from "msw/utils/delay";
import { pageDecorator } from "../../.storybook/decorators";
import preview from "../../.storybook/preview";
import { mockCommands } from "../storybook/mocks/fixtures";
import CommandsPage from "./commands.vue";

const meta = preview.meta({
	component: CommandsPage,
	title: "Pages/Commands",
	tags: ["!autodocs"],
	decorators: [pageDecorator],
	parameters: {
		layout: "fullscreen",
	},
});

export const WithCommands = meta.story();

export const Empty = meta.story({
	beforeEach({ msw }) {
		msw.use(http.get(/\/commands$/, () => HttpResponse.json([])));
	},
});

export const Loading = meta.story({
	beforeEach({ msw }) {
		// Keep loading stable throughout snapshot capture.
		msw.use(
			http.get(/\/commands$/, async () => {
				await delay("infinite");
				return HttpResponse.json(mockCommands);
			}),
		);
	},
});

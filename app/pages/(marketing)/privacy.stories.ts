import { pageDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import PrivacyPage from "./privacy.vue";

const meta = preview.meta({
	component: PrivacyPage,
	title: "Pages/Marketing/Privacy",
	decorators: [pageDecorator],
	parameters: {
		layout: "fullscreen",
	},
});

export const Default = meta.story();

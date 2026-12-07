import { pageDecorator } from "../../../../.storybook/decorators";
import preview from "../../../../.storybook/preview";
import StarylPage from "./index.vue";

const meta = preview.meta({
	component: StarylPage,
	title: "Pages/Marketing/Staryl",
	decorators: [pageDecorator],
	parameters: {
		layout: "fullscreen",
	},
});

export const Default = meta.story();

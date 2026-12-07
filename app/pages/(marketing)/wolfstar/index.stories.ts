import { pageDecorator } from "../../../../.storybook/decorators";
import preview from "../../../../.storybook/preview";
import WolfStarPage from "./index.vue";

const meta = preview.meta({
	component: WolfStarPage,
	title: "Pages/Marketing/WolfStar",
	tags: ["!autodocs"],
	decorators: [pageDecorator],
	parameters: {
		layout: "fullscreen",
	},
});

export const Default = meta.story();

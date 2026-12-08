import { pageDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import TermsPage from "./terms.vue";

const meta = preview.meta({
	component: TermsPage,
	title: "Pages/Marketing/Terms",
	tags: ["!autodocs"],
	decorators: [pageDecorator],
	parameters: {
		layout: "fullscreen",
	},
});

export const Default = meta.story();

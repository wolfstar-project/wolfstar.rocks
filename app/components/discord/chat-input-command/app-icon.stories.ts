import { discordDecorator } from "../../../../.storybook/decorators";
import preview from "../../../../.storybook/preview";
import DiscordChatInputCommandAppIcon from "./app-icon.vue";

const meta = preview.meta({
	component: DiscordChatInputCommandAppIcon,
	title: "Components/Discord/ChatInputCommandAppIcon",
	decorators: [discordDecorator],
	args: {
		app: "wolfstar",
		size: "row",
	},
	argTypes: {
		app: {
			control: "select",
			options: ["wolfstar", "staryl", "ring", "fmbot", "utilsbot", "catbot", "dyno"],
		},
		size: {
			control: "inline-radio",
			options: ["header", "rail", "row"],
		},
	},
});

export const Row = meta.story();

export const Rail = meta.story({
	args: {
		size: "rail",
	},
});

export const Header = meta.story({
	args: {
		size: "header",
	},
});

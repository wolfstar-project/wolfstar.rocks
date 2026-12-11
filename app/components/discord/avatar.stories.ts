import { discordDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import DiscordAvatar from "./avatar.vue";

const meta = preview.meta({
	component: DiscordAvatar,
	title: "Components/Discord/Avatar",
	decorators: [discordDecorator],
	args: {
		user: "wolfstar",
		size: "medium",
	},
	argTypes: {
		user: {
			control: "select",
			options: ["baddie", "louduser", "redstar", "stella", "wolfstar"],
		},
		size: {
			control: "inline-radio",
			options: ["medium", "tiny"],
		},
	},
});

export const Medium = meta.story();

export const Tiny = meta.story({
	args: {
		size: "tiny",
		user: "stella",
	},
});

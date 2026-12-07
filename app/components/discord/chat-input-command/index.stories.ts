import { discordDecorator } from "../../../../.storybook/decorators";
import preview from "../../../../.storybook/preview";
import DiscordChatInputCommand from "./index.vue";

const meta = preview.meta({
	component: DiscordChatInputCommand,
	title: "Components/Discord/ChatInputCommand",
	decorators: [discordDecorator],
	args: {
		name: "warn",
		options: [
			{ name: "user", value: "@baddie" },
			{ name: "reason", value: "spam", focused: true },
		],
	},
});

export const Warn = meta.story();

export const WithSubcommand = meta.story({
	args: {
		name: "conf",
		subcommand: "menu",
		options: [],
	},
});

export const WithSubcommandGroup = meta.story({
	args: {
		name: "moderation",
		subcommandGroup: "case",
		subcommand: "view",
		options: [{ name: "case", value: "3", focused: true }],
	},
});

import { discordDecorator } from "../../../../.storybook/decorators";
import preview from "../../../../.storybook/preview";
import DiscordChannelWelcome from "./welcome.vue";

const meta = preview.meta({
	component: DiscordChannelWelcome,
	title: "Components/Discord/ChannelWelcome",
	decorators: [discordDecorator],
	args: {
		channelName: "mod-commands",
		date: "July 16, 2026",
		dateTime: "2026-07-16",
		topic: "WolfStar moderation commands — try a slash command below.",
	},
});

export const Default = meta.story();

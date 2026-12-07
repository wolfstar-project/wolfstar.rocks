import { discordDecorator } from "../../../../.storybook/decorators";
import preview from "../../../../.storybook/preview";
import DiscordChannelHeader from "./header.vue";

const meta = preview.meta({
	component: DiscordChannelHeader,
	title: "Components/Discord/ChannelHeader",
	decorators: [discordDecorator],
	args: {
		name: "mod-commands",
		type: "text",
		topic: "Try WolfStar slash commands in this channel",
		searchPlaceholder: "Search",
		onlineCount: 19,
		notificationCount: 48,
		membersOpen: true,
	},
});

export const Default = meta.story();

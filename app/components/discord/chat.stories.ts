import { discordChatMessages } from "~/storybook/discord-fixtures";
import { discordDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import DiscordChat from "./chat.vue";

const meta = preview.meta({
	component: DiscordChat,
	title: "Components/Discord/Chat",
	decorators: [discordDecorator],
	args: {
		channelName: "mod-commands",
		date: "July 16, 2026",
		dateTime: "2026-07-16",
		messages: discordChatMessages,
	},
});

export const Default = meta.story({
	render: (args) => ({
		components: { DiscordChat },
		setup: () => ({ args }),
		template: `
			<div class="h-[28rem] overflow-hidden rounded-md">
				<DiscordChat v-bind="args" class="h-full" />
			</div>
		`,
	}),
});

import { discordOfflineMembers, discordOnlineMembers } from "~/storybook/discord-fixtures";
import { discordDecorator } from "../../../../.storybook/decorators";
import preview from "../../../../.storybook/preview";
import DiscordChannelInfo from "./info.vue";

const meta = preview.meta({
	component: DiscordChannelInfo,
	title: "Components/Discord/ChannelInfo",
	decorators: [discordDecorator],
	args: {
		name: "mod-commands",
		online: discordOnlineMembers,
		offline: discordOfflineMembers,
	},
	parameters: {
		layout: "fullscreen",
	},
	render: (args) => ({
		components: { DiscordChannelInfo },
		setup: () => ({ args }),
		template: `
			<div class="relative mx-auto h-160 w-full max-w-md overflow-hidden">
				<DiscordChannelInfo v-bind="args" />
			</div>
		`,
	}),
});

export const Members = meta.story();

export const ThreadsEmpty = meta.story({
	args: {
		initialTab: "threads",
	},
});

export const MediaEmpty = meta.story({
	args: {
		initialTab: "media",
	},
});

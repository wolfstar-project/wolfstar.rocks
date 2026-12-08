import { discordDecorator } from "../../../../.storybook/decorators";
import preview from "../../../../.storybook/preview";
import DiscordChatInputCommandMatched from "./matched.vue";

const meta = preview.meta({
	component: DiscordChatInputCommandMatched,
	title: "Components/Discord/ChatInputCommandMatched",
	decorators: [discordDecorator],
	args: {
		name: "ban",
		active: true,
		options: [
			{ name: "user", value: "@baddie" },
			{ name: "reason", description: "Reason for the ban", focused: true },
		],
	},
});

export const Default = meta.story({
	render: (args) => ({
		components: { DiscordChatInputCommandMatched },
		setup: () => ({ args }),
		template: `
			<div role="listbox" aria-label="Matched slash commands" class="max-w-xl">
				<DiscordChatInputCommandMatched v-bind="args" />
			</div>
		`,
	}),
});

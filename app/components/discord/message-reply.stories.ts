import { discordDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import DiscordMessageReply from "./message-reply.vue";

const meta = preview.meta({
	component: DiscordMessageReply,
	title: "Components/Discord/MessageReply",
	decorators: [discordDecorator],
	args: {
		kind: "command",
		user: "stella",
		commandName: "warn",
	},
});

export const Command = meta.story({
	render: (args) => ({
		components: { DiscordMessageReply },
		setup: () => ({ args }),
		template: `
			<div class="ps-8" style="--message-reply-avatar-size: 1rem; --message-reply-gutter: 1rem;">
				<DiscordMessageReply v-bind="args" />
			</div>
		`,
	}),
});

export const Message = meta.story({
	args: {
		kind: "message",
		user: "stella",
		content: "Can someone help with mutes?",
		commandName: undefined,
	},
	render: (args) => ({
		components: { DiscordMessageReply },
		setup: () => ({ args }),
		template: `
			<div class="ps-8" style="--message-reply-avatar-size: 1rem; --message-reply-gutter: 1rem;">
				<DiscordMessageReply v-bind="args" />
			</div>
		`,
	}),
});

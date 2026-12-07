import { discordDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import DiscordMention from "./mention.vue";

const meta = preview.meta({
	component: DiscordMention,
	title: "Components/Discord/Mention",
	decorators: [discordDecorator],
	args: {
		kind: "mention",
	},
});

export const User = meta.story({
	args: {
		avatar: "/avatars/wolfstar.png",
	},
	render: (args) => ({
		components: { DiscordMention },
		setup: () => ({ args }),
		template: `<DiscordMention v-bind="args">Wolfy</DiscordMention>`,
	}),
});

export const UserWithoutAvatar = meta.story({
	render: (args) => ({
		components: { DiscordMention },
		setup: () => ({ args }),
		template: `<DiscordMention v-bind="args">baddie</DiscordMention>`,
	}),
});

export const App = meta.story({
	args: {
		kind: "app",
	},
	render: (args) => ({
		components: { DiscordMention },
		setup: () => ({ args }),
		template: `<DiscordMention v-bind="args">WolfStar</DiscordMention>`,
	}),
});

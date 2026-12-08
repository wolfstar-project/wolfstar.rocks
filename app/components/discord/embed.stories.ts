import { caseEmbedColor } from "~/storybook/discord-fixtures";
import { discordDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import DiscordEmbed from "./embed.vue";
import DiscordMention from "./mention.vue";

const meta = preview.meta({
	component: DiscordEmbed,
	title: "Components/Discord/Embed",
	decorators: [discordDecorator],
	args: {
		color: caseEmbedColor,
		author: {
			icon: "/avatars/redstar.png",
			name: "@redstar071 (605162125027049472)",
		},
		footer: {
			icon: "/avatars/wolfstar.png",
			text: "Case 3",
		},
		timestamp: 1_721_145_000_000,
	},
});

export const Case = meta.story({
	render: (args) => ({
		components: { DiscordEmbed, DiscordMention },
		setup: () => ({ args }),
		template: `
			<DiscordEmbed v-bind="args">
				<span><strong>❯ Type:</strong>{{ " " }}Warning</span><br />
				<span>
					<strong>❯ User:</strong>{{ " " }}
					<DiscordMention kind="mention" avatar="/avatars/baddie.png"
						>baddie</DiscordMention
					>
					{{ " " }}(957060182561669132)
				</span><br />
				<span>
					<strong>❯ Reason:</strong>{{ " " }}
					<em>Please use <code>/case edit</code> to set a reason.</em>
				</span>
			</DiscordEmbed>
		`,
	}),
});

export const WithTitle = meta.story({
	args: {
		title: "Moderation case",
		author: undefined,
	},
	render: (args) => ({
		components: { DiscordEmbed, DiscordMention },
		setup: () => ({ args }),
		template: `
			<DiscordEmbed v-bind="args">
				<span><strong>❯ Type:</strong>{{ " " }}Warning</span><br />
				<span>
					<strong>❯ User:</strong>{{ " " }}
					<DiscordMention kind="mention" avatar="/avatars/baddie.png"
						>baddie</DiscordMention
					>
				</span><br />
				<span><strong>❯ Reason:</strong>{{ " " }}spam</span><br />
				<span>
					<strong>❯ Moderator:</strong>{{ " " }}
					<DiscordMention kind="mention" avatar="/avatars/stella.png"
						>stella</DiscordMention
					>
				</span>
			</DiscordEmbed>
		`,
	}),
});

export const WithAuthor = meta.story({
	args: {
		title: undefined,
		author: {
			icon: "/avatars/wolfstar.png",
			name: "WolfStar",
		},
		footer: undefined,
		timestamp: undefined,
	},
	render: (args) => ({
		components: { DiscordEmbed },
		setup: () => ({ args }),
		template: `<DiscordEmbed v-bind="args">Configuration saved successfully.</DiscordEmbed>`,
	}),
});

/** No colour: the bar is neutral, as Discord draws an embed that sets none. */
export const WithoutColor = meta.story({
	args: {
		color: undefined,
		title: "Configuration saved",
		author: undefined,
		footer: undefined,
		timestamp: undefined,
	},
	render: (args) => ({
		components: { DiscordEmbed },
		setup: () => ({ args }),
		template: `<DiscordEmbed v-bind="args">The prefix is now <code>!</code>.</DiscordEmbed>`,
	}),
});

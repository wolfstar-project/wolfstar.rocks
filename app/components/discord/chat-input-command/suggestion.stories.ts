import { discordDecorator } from "../../../../.storybook/decorators";
import preview from "../../../../.storybook/preview";
import DiscordChatInputCommandSuggestion from "./suggestion.vue";

const meta = preview.meta({
	component: DiscordChatInputCommandSuggestion,
	title: "Components/Discord/ChatInputCommandSuggestion",
	decorators: [discordDecorator],
	args: {
		name: "warn",
		description: "Warn a member in the server",
		app: "wolfstar",
		active: true,
		disabled: false,
	},
});

export const Active = meta.story({
	render: (args) => ({
		components: { DiscordChatInputCommandSuggestion },
		setup: () => ({ args }),
		template: `
			<div role="listbox" aria-label="Slash command suggestions" class="max-w-xl">
				<DiscordChatInputCommandSuggestion v-bind="args" />
			</div>
		`,
	}),
});

export const Inactive = meta.story({
	args: {
		active: false,
		name: "ban",
		description: "Ban a member from the server",
	},
	render: (args) => ({
		components: { DiscordChatInputCommandSuggestion },
		setup: () => ({ args }),
		template: `
			<div role="listbox" aria-label="Slash command suggestions" class="max-w-xl">
				<DiscordChatInputCommandSuggestion v-bind="args" />
			</div>
		`,
	}),
});

export const Disabled = meta.story({
	args: {
		active: false,
		disabled: true,
		app: "dyno",
		name: "ban",
		description: "Third-party command (not selectable in this mock)",
	},
	render: (args) => ({
		components: { DiscordChatInputCommandSuggestion },
		setup: () => ({ args }),
		template: `
			<div role="listbox" aria-label="Slash command suggestions" class="max-w-xl">
				<DiscordChatInputCommandSuggestion v-bind="args" />
			</div>
		`,
	}),
});

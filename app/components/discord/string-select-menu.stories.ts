import { confSelectOptions } from "~/storybook/discord-fixtures";
import { discordDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import DiscordStringSelectMenu from "./string-select-menu.vue";

const meta = preview.meta({
	component: DiscordStringSelectMenu,
	title: "Components/Discord/StringSelectMenu",
	decorators: [discordDecorator],
	args: {
		options: confSelectOptions,
		placeholder: "Choose an option...",
		disabled: false,
		ariaLabel: "Select an option",
	},
});

export const Default = meta.story({
	render: (args) => ({
		components: { DiscordStringSelectMenu },
		setup: () => ({ args }),
		template: `
			<div class="max-w-md">
				<DiscordStringSelectMenu v-bind="args" />
			</div>
		`,
	}),
});

/** Near the composer the listbox opens upwards, as Discord's does. Near the top it flips down. */
export const NearComposer = meta.story({
	render: (args) => ({
		components: { DiscordStringSelectMenu },
		setup: () => ({ args }),
		template: `
			<div class="relative flex h-[28rem] max-w-md flex-col justify-end overflow-hidden rounded border border-default p-4">
				<DiscordStringSelectMenu v-bind="args" />
				<p class="mt-3 text-sm text-muted">Message #mod_commands</p>
			</div>
		`,
	}),
});

/** Unicode emoji, which newt/ui draws itself in the row and on the trigger. */
export const UnicodeEmoji = meta.story({
	args: {
		options: [
			{ value: "news", label: "Announcements", emoji: "📣" },
			{ value: "events", label: "Events", emoji: "🎉" },
			{ value: "patches", label: "Patch notes", emoji: "🛠️" },
		],
		placeholder: "Choose what to hear about",
	},
	render: (args) => ({
		components: { DiscordStringSelectMenu },
		setup: () => ({ args }),
		template: `
			<div class="flex h-[20rem] max-w-md flex-col justify-end">
				<DiscordStringSelectMenu v-bind="args" />
			</div>
		`,
	}),
});

export const Disabled = meta.story({
	args: {
		disabled: true,
	},
	render: (args) => ({
		components: { DiscordStringSelectMenu },
		setup: () => ({ args }),
		template: `
			<div class="max-w-md">
				<DiscordStringSelectMenu v-bind="args" />
			</div>
		`,
	}),
});

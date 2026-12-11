import { discordDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import DiscordChatInputCommand from "./chat-input-command/index.vue";
import DiscordChatMessageComposer from "./chat-message-composer.vue";

const meta = preview.meta({
	component: DiscordChatMessageComposer,
	title: "Components/Discord/ChatMessageComposer",
	decorators: [discordDecorator],
	args: {
		channelName: "mod-commands",
		modelValue: "",
		layout: "default",
	},
	argTypes: {
		layout: {
			control: "inline-radio",
			options: ["default", "narrow"],
		},
	},
});

export const Empty = meta.story();

export const WithSlash = meta.story({
	args: {
		modelValue: "/warn",
	},
});

/** A field of its own: the command as a chip, then an input for its last option. */
export const WithCommand = meta.story({
	args: {
		placeholder: "Reason for the warning",
	},
	render: (args) => ({
		components: { DiscordChatInputCommand, DiscordChatMessageComposer },
		setup: () => ({ args }),
		template: `
			<DiscordChatMessageComposer v-bind="args">
				<template #input="{ value, setValue, inputProps }">
					<DiscordChatInputCommand
						name="warn"
						class="shrink-0"
						:options="[{ name: 'user', value: '@baddie' }]"
					/>
					<input
						v-bind="inputProps"
						:value="value"
						class="w-full min-w-0 border-0 bg-transparent text-[15px] text-newt-text-primary outline-none placeholder:text-newt-text-muted"
						@input="setValue($event.target.value)"
					/>
				</template>
			</DiscordChatMessageComposer>
		`,
	}),
});

/** The phone bar: apps beside the pill, the emoji until there is text. */
export const Narrow = meta.story({
	args: {
		layout: "narrow",
	},
	render: (args) => ({
		components: { DiscordChatMessageComposer },
		setup: () => ({ args }),
		template: `
			<div class="max-w-[360px]">
				<DiscordChatMessageComposer v-bind="args" />
			</div>
		`,
	}),
});

export const NarrowWithSlash = meta.story({
	...Narrow.input,
	args: {
		layout: "narrow",
		modelValue: "/warn",
	},
});

import { discordDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import DiscordRole from "./role.vue";

const meta = preview.meta({
	component: DiscordRole,
	title: "Components/Discord/Role",
	decorators: [discordDecorator],
	args: {
		color: "#5865F2",
	},
});

export const Default = meta.story({
	render: (args) => ({
		components: { DiscordRole },
		setup: () => ({ args }),
		template: `<DiscordRole v-bind="args">Moderator</DiscordRole>`,
	}),
});

export const CustomColor = meta.story({
	args: {
		color: "#EB459E",
	},
	render: (args) => ({
		components: { DiscordRole },
		setup: () => ({ args }),
		template: `<DiscordRole v-bind="args">Developers</DiscordRole>`,
	}),
});

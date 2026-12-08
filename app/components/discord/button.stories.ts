import { discordDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import DiscordButton from "./button.vue";

const meta = preview.meta({
	component: DiscordButton,
	title: "Components/Discord/Button",
	decorators: [discordDecorator],
	args: {
		label: "Primary",
		variant: "primary",
		disabled: true,
	},
	argTypes: {
		variant: {
			control: "select",
			options: ["primary", "secondary", "success", "danger", "link"],
		},
	},
});

export const Primary = meta.story();

export const Secondary = meta.story({
	args: {
		label: "Cancel",
		variant: "secondary",
	},
});

export const Success = meta.story({
	args: {
		label: "Confirm",
		variant: "success",
	},
});

export const Danger = meta.story({
	args: {
		label: "Stop",
		variant: "danger",
		icon: "ph:stop-fill",
	},
});

export const Link = meta.story({
	args: {
		label: "Learn more",
		variant: "link",
	},
});

/** An icon and no label, as the reset button of `/settings server`: no empty label box. */
export const IconOnly = meta.story({
	args: {
		label: undefined,
		variant: "secondary",
		icon: "twemoji:counterclockwise-arrows-button",
	},
});

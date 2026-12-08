import { discordDecorator } from "../../../../.storybook/decorators";
import preview from "../../../../.storybook/preview";
import DiscordV2Separator from "./separator.vue";

const meta = preview.meta({
	component: DiscordV2Separator,
	title: "Components/Discord/V2/Separator",
	decorators: [discordDecorator],
	args: {
		spacing: "small",
		divider: true,
	},
});

export const Small = meta.story();

export const Large = meta.story({
	args: {
		spacing: "large",
	},
});

export const WithoutDivider = meta.story({
	args: {
		divider: false,
	},
});

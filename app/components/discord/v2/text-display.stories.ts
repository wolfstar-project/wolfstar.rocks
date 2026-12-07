import { discordDecorator } from "../../../../.storybook/decorators";
import preview from "../../../../.storybook/preview";
import DiscordV2TextDisplay from "./text-display.vue";

const meta = preview.meta({
	component: DiscordV2TextDisplay,
	title: "Components/Discord/V2/TextDisplay",
	decorators: [discordDecorator],
});

export const Default = meta.story({
	render: () => ({
		components: { DiscordV2TextDisplay },
		template: `
			<DiscordV2TextDisplay>
Currently at: 📁 Root
Use the menu below to navigate.
			</DiscordV2TextDisplay>
		`,
	}),
});

/** `##`: a heading size, rendered as a real heading. */
export const Heading = meta.story({
	render: () => ({
		components: { DiscordV2TextDisplay },
		template: `<DiscordV2TextDisplay size="heading-2" as="h2">Core Configurations</DiscordV2TextDisplay>`,
	}),
});

/** `-#`: the small muted line under a message. */
export const Subtext = meta.story({
	render: () => ({
		components: { DiscordV2TextDisplay },
		template: `<DiscordV2TextDisplay size="subtext">⏳ This menu closes in 15 minutes if it is not used.</DiscordV2TextDisplay>`,
	}),
});

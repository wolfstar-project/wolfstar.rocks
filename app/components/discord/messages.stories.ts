import { discordDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import DiscordMessage from "./message.vue";
import DiscordMessages from "./messages.vue";

const meta = preview.meta({
	component: DiscordMessages,
	title: "Components/Discord/Messages",
	decorators: [discordDecorator],
});

export const Default = meta.story({
	render: () => ({
		components: { DiscordMessages, DiscordMessage },
		template: `
			<DiscordMessages>
				<DiscordMessage name="stella" timestamp="Today at 15:47">
					Can someone mute Baddie?
				</DiscordMessage>
				<DiscordMessage name="wolfstar" timestamp="Today at 15:49">
					✅ Created case 3 | @baddie
				</DiscordMessage>
			</DiscordMessages>
		`,
	}),
});

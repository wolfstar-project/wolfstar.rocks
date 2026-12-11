import { confAccentColor, confSelectOptions } from "~/storybook/discord-fixtures";
import { discordDecorator } from "../../../../.storybook/decorators";
import preview from "../../../../.storybook/preview";
import DiscordActionRow from "../action-row.vue";
import DiscordButton from "../button.vue";
import DiscordStringSelectMenu from "../string-select-menu.vue";
import DiscordV2Container from "./container.vue";
import DiscordV2Separator from "./separator.vue";
import DiscordV2TextDisplay from "./text-display.vue";

const meta = preview.meta({
	component: DiscordV2Container,
	title: "Components/Discord/V2/Container",
	decorators: [discordDecorator],
	args: {
		accentColor: confAccentColor,
	},
});

export const ConfMenu = meta.story({
	render: (args) => ({
		components: {
			DiscordV2Container,
			DiscordV2TextDisplay,
			DiscordV2Separator,
			DiscordActionRow,
			DiscordStringSelectMenu,
			DiscordButton,
		},
		setup: () => ({ args, confSelectOptions }),
		template: `
			<DiscordV2Container v-bind="args">
				<DiscordV2TextDisplay>
Currently at: 📁 Root
Use the menu below to navigate:

📁 permissions
📁 channels
⚙️ prefix
				</DiscordV2TextDisplay>
				<DiscordV2Separator />
				<DiscordActionRow>
					<DiscordStringSelectMenu
						:options="confSelectOptions"
						placeholder="Choose an option..."
					/>
				</DiscordActionRow>
				<DiscordActionRow>
					<DiscordButton label="Stop" variant="danger" icon="ph:stop-fill" />
				</DiscordActionRow>
			</DiscordV2Container>
		`,
	}),
});

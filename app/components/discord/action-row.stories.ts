import { discordDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import DiscordActionRow from "./action-row.vue";
import DiscordButton from "./button.vue";

const meta = preview.meta({
	component: DiscordActionRow,
	title: "Components/Discord/ActionRow",
	decorators: [discordDecorator],
});

export const Buttons = meta.story({
	render: () => ({
		components: { DiscordActionRow, DiscordButton },
		template: `
			<DiscordActionRow>
				<DiscordButton label="Confirm" variant="success" />
				<DiscordButton label="Cancel" variant="secondary" />
				<DiscordButton label="Stop" variant="danger" icon="ph:stop-fill" />
			</DiscordActionRow>
		`,
	}),
});

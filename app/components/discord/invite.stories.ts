import { discordDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import DiscordInvite from "./invite.vue";

const meta = preview.meta({
	component: DiscordInvite,
	title: "Components/Discord/Invite",
	decorators: [discordDecorator],
	args: {
		link: "/join",
		online: 150,
		members: 3000,
	},
});

export const Default = meta.story();

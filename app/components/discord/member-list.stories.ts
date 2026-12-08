import { discordOfflineMembers, discordOnlineMembers } from "~/storybook/discord-fixtures";
import { discordDecorator } from "../../../.storybook/decorators";
import preview from "../../../.storybook/preview";
import DiscordMemberList from "./member-list.vue";

const meta = preview.meta({
	component: DiscordMemberList,
	title: "Components/Discord/MemberList",
	decorators: [discordDecorator],
	args: {
		online: discordOnlineMembers,
		offline: discordOfflineMembers,
		label: "Server members",
		showRoles: true,
	},
});

export const Default = meta.story({
	render: (args) => ({
		components: { DiscordMemberList },
		setup: () => ({ args }),
		template: `
			<div class="h-[32rem] overflow-hidden rounded-md">
				<DiscordMemberList v-bind="args" class="h-full" />
			</div>
		`,
	}),
});

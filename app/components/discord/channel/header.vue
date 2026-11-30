<template>
	<!--
		Narrow layout: Mana's NavigatorHeader, as Discord mobile draws a channel.
		The showcase has no channel list and no search, so back and search are decoration.
	-->
	<ManaNavigatorHeader
		as="div"
		title-as="span"
		class="discord-channel-header font-whitney md:hidden"
		back="decoration"
		:back-badge="notificationCount > 0 ? notificationCount : undefined"
		:title="name"
		title-chevron
		:title-label="ts('discord.header.open_info', { name })"
		:subtitle="
			onlineCount === undefined
				? undefined
				: ts('discord.header.online_count', { count: onlineCount })
		"
		:status-dot="onlineCount !== undefined"
		@title-click="emit('open-channel-info')"
	>
		<template #avatar>
			<span class="discord-channel-header-avatar" aria-hidden="true">
				<UIcon :name="typeIcon" class="size-5" />
			</span>
		</template>
		<template #trailing>
			<span
				v-for="icon of MobileDecorativeIcons"
				:key="icon"
				class="mana-nav-header-action"
				data-decoration="true"
				aria-hidden="true"
			>
				<UIcon :name="icon" class="size-5" />
			</span>
		</template>
	</ManaNavigatorHeader>

	<!-- Desktop layout. -->
	<ChannelHeader
		class="discord-channel-header hidden min-h-12 gap-3 ps-4 pe-3 font-whitney md:flex"
	>
		<ChannelHeaderInfo>
			<ChannelHeaderIcon>
				<UIcon :name="typeIcon" class="block size-5" />
			</ChannelHeaderIcon>
			<ChannelHeaderName>{{ name }}</ChannelHeaderName>
			<template v-if="topic">
				<ChannelHeaderDivider />
				<ChannelHeaderTopic>{{ topic }}</ChannelHeaderTopic>
			</template>
		</ChannelHeaderInfo>

		<ChannelHeaderToolbar>
			<!-- Only the member list toggle works in the showcase; the rest is decoration. -->
			<ChannelHeaderAction v-for="icon of DecorativeToolbarIcons" :key="icon" as="span">
				<UIcon :name="icon" class="size-6" />
			</ChannelHeaderAction>
			<ChannelHeaderAction
				:active="membersOpen"
				:aria-label="ts('discord.header.show_members')"
				@click="toggleMembers"
			>
				<UIcon name="discord:members" class="size-6" aria-hidden="true" />
			</ChannelHeaderAction>
			<ChannelHeaderSearch as="span" :placeholder="searchPlaceholderText" />
		</ChannelHeaderToolbar>
	</ChannelHeader>
</template>

<script lang="ts">
type ChannelHeaderType = "text";

interface ChannelHeaderProps {
	name: string;
	/** Discord channel kind — drives the leading type glyph. */
	type?: ChannelHeaderType;
	/** Channel topic shown after the name divider (desktop Discord header). */
	topic?: string;
	/** Placeholder shown in the decorative search field. */
	searchPlaceholder?: string;
	/** Guild name shown in the desktop header. */
	guildName?: string;
	/** Mobile header “X Online” count (Discord mobile channel chrome). */
	onlineCount?: number;
	/** Decorative notification badge on the mobile back control. */
	notificationCount?: number;
	/** Whether the member list sidebar is open (desktop Discord). */
	membersOpen?: boolean;
}

const TypeIcons = {
	text: "discord:text-channel",
} as const satisfies Record<ChannelHeaderType, string>;

/**
 * Order matches Discord desktop channel header:
 * threads → notifications → pins, then the member list toggle and search.
 */
const DecorativeToolbarIcons = [
	"discord:threads",
	"discord:notifications",
	"discord:pins",
] as const;

/** Discord mobile's channel header: voice and search, both decoration here. */
const MobileDecorativeIcons = ["ph:speaker-high-fill", "ph:magnifying-glass-bold"] as const;

interface ChannelHeaderEmits {
	"update:membersOpen": [value: boolean];
	"toggle-members": [];
	/** Mobile: tap channel name to open Members / Media / Pins / … panel. */
	"open-channel-info": [];
}
</script>

<script setup lang="ts">
import {
	ChannelHeader,
	ChannelHeaderAction,
	ChannelHeaderDivider,
	ChannelHeaderIcon,
	ChannelHeaderInfo,
	ChannelHeaderName,
	ChannelHeaderSearch,
	ChannelHeaderToolbar,
	ChannelHeaderTopic,
} from "~/components/ui/channel-header";

const { ts } = useI18n();
const {
	name,
	type = "text",
	topic,
	searchPlaceholder,
	guildName,
	onlineCount,
	notificationCount = 0,
	membersOpen = true,
} = defineProps<ChannelHeaderProps>();

const emit = defineEmits<ChannelHeaderEmits>();

const typeIcon = computed(() => TypeIcons[type]);

const searchPlaceholderText = computed(() => {
	if (guildName) {
		return ts("discord.header.search", { name: guildName });
	}
	return searchPlaceholder ?? ts("discord.header.search_plain");
});

function toggleMembers() {
	emit("toggle-members");
	emit("update:membersOpen", !membersOpen);
}
</script>

<style scoped>
/* The channel's type glyph sits where Mana's header puts an avatar. */
.discord-channel-header-avatar {
	display: inline-flex;
	flex-shrink: 0;
	align-items: center;
	justify-content: center;
	margin-inline-end: -6px;
	color: var(--newt-text-muted);
}
</style>

<template>
	<Invite class="@container mt-2">
		<InviteEyebrow>You've been invited to join a server</InviteEyebrow>
		<!-- In a narrow message, as on Discord mobile, Join takes its own row under the server. -->
		<InviteBody class="flex-wrap gap-y-3">
			<InviteIcon
				:as="NuxtImg"
				src="/avatars/wolfstar.png"
				alt="WolfStar Lounge server icon"
				width="48"
				height="48"
				loading="lazy"
				decoding="async"
				class="rounded-full"
			/>
			<InviteInfo>
				<InviteName :as="NuxtLink" :href="link">WolfStar Lounge</InviteName>
				<InviteCounts class="flex-wrap gap-y-0.5">
					<InviteCount online class="whitespace-nowrap"
						>{{ online.toLocaleString() }} Online</InviteCount
					>
					<InviteCount class="whitespace-nowrap"
						>{{ members.toLocaleString() }} Members</InviteCount
					>
				</InviteCounts>
			</InviteInfo>
			<Button
				:as="NuxtLink"
				:href="link"
				variant="success"
				size="sm"
				class="shrink-0 @max-xs:w-full"
				>Join</Button
			>
		</InviteBody>
	</Invite>
</template>

<script lang="ts">
interface InviteProps {
	link: string;
	online?: number;
	members?: number;
}
</script>

<script setup lang="ts">
import { NuxtLink } from "#components";
import { Button } from "~/components/ui/button";
import {
	Invite,
	InviteBody,
	InviteCount,
	InviteCounts,
	InviteEyebrow,
	InviteIcon,
	InviteInfo,
	InviteName,
} from "~/components/ui/invite";

// The `as` prop takes a component, and `#components` types NuxtImg as a generic one.
const NuxtImg = resolveComponent("NuxtImg");

const { link, online = 0, members = 0 } = defineProps<InviteProps>();
</script>

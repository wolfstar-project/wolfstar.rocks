<template>
	<div v-if="thread" class="dm-thread">
		<div
			ref="log"
			role="log"
			class="dm-log"
			:aria-label="ts('dashboard.dm.log_aria', { name: thread.name })"
			:aria-busy="status === 'pending'"
		>
			<div class="flex flex-col items-start gap-1.5 pt-2 pb-5">
				<ManaAvatar :src="thread.avatar" :size="72" />
				<div class="mt-1.5 flex items-center gap-2">
					<h2 class="text-[1.625rem] leading-tight font-bold">{{ thread.name }}</h2>
					<ManaAppTag :label="ts('dashboard.dm.bot_tag')" />
				</div>
				<p class="max-w-130 text-sm leading-normal text-toned">
					{{ ts("dashboard.dm.intro", { name: thread.name }) }}
					{{ ts(thread.introKey) }}
				</p>
			</div>

			<div v-if="status === 'pending'" class="flex flex-col gap-5 py-2">
				<div v-for="row in 3" :key="row" class="flex gap-4">
					<Skeleton class="size-10 shrink-0 rounded-full" />
					<div class="flex grow flex-col gap-2">
						<Skeleton class="h-4 w-40" />
						<Skeleton class="h-16 w-full max-w-130" />
					</div>
				</div>
			</div>

			<UAlert
				v-else-if="status === 'error'"
				color="error"
				variant="subtle"
				icon="ic:round-error-outline"
				:title="ts('dashboard.dm.load_failed')"
				:actions="[
					{
						label: ts('common.retry'),
						color: 'error',
						variant: 'outline',
						onClick: () => reload(thread!.id),
					},
				]"
			/>

			<template v-for="group of days" v-else :key="group.day">
				<ManaMessageDivider :label="formatDay(group.day)" />
				<div role="list" class="dm-day">
					<ManaMessageItem
						v-for="(item, index) of group.news"
						:key="item.id"
						:author="thread.author ?? thread.name"
						:avatar-src="thread.avatar"
						:timestamp="formatActivityTime(item.at, now, timeLocale)"
						:iso-timestamp="item.at"
						:compact-timestamp="formatClock(item.at)"
						:grouped="isContinued(group.news, index)"
						:compact
						:reactions="reactionsOf(item)"
						:reactions-label="ts('dashboard.dm.reactions')"
						:actions-label="ts('dashboard.dm.actions')"
					>
						<template #badges>
							<ManaAppTag :label="ts('dashboard.dm.bot_tag')" />
						</template>
						<template v-if="item.content" #default>
							<DashboardPostMarkdown :source="item.content" />
						</template>
						<template v-if="hasAccessory(item)" #accessory>
							<template v-for="(part, partIndex) of item.components" :key="partIndex">
								<DiscordV2Container
									v-if="part.kind === 'container'"
									:accent-color="part.accent"
								>
									<DashboardPostBlock
										v-for="(block, blockIndex) of part.components"
										:key="blockIndex"
										:block
									/>
								</DiscordV2Container>
								<DashboardPostBlock v-else :block="part" />
							</template>
							<ManaEmbed
								v-for="(embed, embedIndex) of item.embeds"
								:key="embedIndex"
								:title="embed.title"
								:url="embed.url"
								:color="embed.color"
								:image="embed.image"
							>
								<template v-if="embed.description" #default>
									<DashboardPostMarkdown :source="embed.description" />
								</template>
							</ManaEmbed>
							<AppInvite v-for="app of item.apps" :key="app.id">
								<AppInviteBanner v-if="app.cover" :src="app.cover" />
								<AppInviteBody>
									<AppInviteHeader>
										<AppInviteIcon v-if="app.icon" :src="app.icon" />
										<AppInviteInfo>
											<AppInviteName>{{ app.name }}</AppInviteName>
											<AppInviteDescription v-if="app.description">
												{{ app.description }}
											</AppInviteDescription>
										</AppInviteInfo>
									</AppInviteHeader>
									<ManaButton
										:to="app.url"
										target="_blank"
										rel="noopener noreferrer"
										variant="secondary"
										full-width
										:text="ts('dashboard.dm.app_invite', { name: app.name })"
									/>
								</AppInviteBody>
							</AppInvite>
							<DashboardZoomableImage
								v-for="image of item.images"
								:key="image.url"
								:image="{ src: image.url }"
								class="w-fit max-w-full"
							>
								<img
									:src="image.url"
									:width="image.width"
									:height="image.height"
									alt=""
									loading="lazy"
									class="max-h-87.5 w-auto max-w-full rounded-md"
								/>
							</DashboardZoomableImage>
						</template>
						<template #actions>
							<a
								:href="item.url"
								target="_blank"
								rel="noopener noreferrer"
								class="cv-message-action dm-open"
								:aria-label="ts('dashboard.dm.open_in_discord')"
								:title="ts('dashboard.dm.open_in_discord')"
							>
								<Icon name="ic:round-open-in-new" :size="16" aria-hidden="true" />
							</a>
						</template>
					</ManaMessageItem>
				</div>
			</template>
		</div>

		<DashboardImageViewer v-model="viewing" />

		<div class="flex shrink-0 flex-col gap-2 px-4 pb-4">
			<slot name="notice"></slot>
			<UAlert
				color="neutral"
				variant="soft"
				icon="ic:round-warning"
				:description="ts('dashboard.dm.no_reply', { name: thread.name })"
				:ui="{ description: 'text-sm text-muted' }"
			/>
		</div>
	</div>
</template>

<script setup lang="ts">
import type { Announcement } from "#shared/types/announcement";
import type { ViewableImage } from "~/composables/useImageViewer";
import {
	AppInvite,
	AppInviteBanner,
	AppInviteBody,
	AppInviteDescription,
	AppInviteHeader,
	AppInviteIcon,
	AppInviteInfo,
	AppInviteName,
} from "~/components/ui/app-invite";
import { Skeleton } from "~/components/ui/skeleton";

/**
 * The open thread of the Home: a bot's posts, read-only, drawn with Mana's
 * message blocks. The markdown, the app invites, the Components V2 layouts
 * and the loading placeholders stay newt/ui's: Mana has no Vue-safe markdown
 * (its parser is fetched from Discord) and none of the others. Opening the
 * thread marks its posts read.
 */
const { ts, tc } = useI18n();
const { locale, timeLocale } = useAppLocale();
const { thread, markRead, statusOf, reload } = useDirectMessages();
const { isPhone, screen } = usePhoneScreen();
// The message display the reader picked in the preferences, as Discord's.
const messageDisplay = useLogDensity();
const compact = computed(() => messageDisplay.value === "compact");

const now = useNow({ scheduler: (cb) => useIntervalFn(cb, 60_000) });
const status = computed(() => (thread.value ? statusOf(thread.value) : "ready"));
const days = computed(() => groupNewsByDay(thread.value?.news ?? []));

function formatDay(day: string): string {
	return new Date(day).toLocaleDateString(locale.value, { dateStyle: "long" });
}

/** The hour and minute alone, for the margin of a post that joins another. */
function formatClock(at: string): string {
	return new Date(at).toLocaleTimeString(timeLocale.value, {
		hour: "2-digit",
		minute: "2-digit",
	});
}

/** Compact posts each keep their own line of time and name, as Discord's. */
function isContinued(news: readonly Announcement[], index: number): boolean {
	const item = news[index];
	return !compact.value && item !== undefined && continuesPost(news[index - 1], item);
}

function hasAccessory(item: Announcement): boolean {
	return (
		item.components.length > 0 ||
		item.embeds.length > 0 ||
		item.apps.length > 0 ||
		item.images.length > 0
	);
}

/** Discord's counts, read-only: the dashboard cannot react as the reader. */
function reactionsOf(item: Announcement) {
	return item.reactions.map((reaction) => ({
		id: reaction.image ?? reaction.name,
		count: reaction.count,
		emoji: reaction.image ? undefined : reaction.name,
		emojiSrc: reaction.image,
		label: tc("dashboard.dm.reaction", { count: reaction.count, emoji: reaction.name }),
	}));
}

const log = useTemplateRef<HTMLElement>("log");

// Any picture of a post below opens at full size, over the thread.
const viewing = ref<ViewableImage | null>(null);
provideImageViewer((image) => {
	viewing.value = image;
});

// A thread opens on its newest post, as a conversation does, and is read. A
// phone's list keeps the thread mounted but hidden: it is read once shown.
function openNewest() {
	if (!thread.value || (isPhone.value && screen.value !== "page")) return;
	markRead(thread.value);
	if (log.value) log.value.scrollTop = log.value.scrollHeight;
}

onMounted(openNewest);
// The screen and the width both decide whether the thread is shown.
watch(
	() => [thread.value?.id, thread.value?.news.length, screen.value, isPhone.value],
	openNewest,
	{
		flush: "post",
	},
);
</script>

<style scoped>
@reference "@/assets/css/main.css";

.dm-thread {
	@apply flex min-h-0 flex-1 flex-col;
}

.dm-log {
	@apply min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6;
}

/* A day's posts, under its divider. */
.dm-day {
	@apply flex flex-col pb-4;
}

/* Mana zeroes the gap above a list's first post, which is right at the top of
   a channel but, under a day's divider, sets the post against the date. */
.dm-day > :deep(.cv-message[data-group-start="true"]:first-child) {
	margin-top: 1.0625rem;
}

/* A post's name keeps one line with its tag and time: a long name is cut with
   an ellipsis rather than pushing them under it. */
.dm-log :deep(.cozy_2i8Bfm .header_2i8Bfm) {
	@apply flex items-center;
}

.dm-log :deep(.cozy_2i8Bfm .headerText_2i8Bfm) {
	@apply flex min-w-0 items-center;
}

.dm-log :deep(.cozy_2i8Bfm .username_2i8Bfm) {
	@apply min-w-0 truncate;
}

.dm-log :deep(.cozy_2i8Bfm .timestampInline_2i8Bfm) {
	@apply shrink-0 whitespace-nowrap;
}

/* A phone has no room for Discord's wide gutters: the avatar sits at the
   screen's padding and the text a little right of it, as on Discord's phone. */
@variant max-sm {
	.dm-log {
		--custom-message-margin-horizontal: 0px;
		--custom-message-margin-left-content-cozy: calc(var(--custom-message-avatar-size) + 12px);
	}
}

/* Mana's actions bar is `display: none` until the post is hovered or holds
   focus, so its link could never take focus from the keyboard. It is hidden
   with opacity instead, and takes no clicks while hidden: it floats over the
   post above. */
.dm-log :deep(.cv-message-actions) {
	display: flex;
	opacity: 0;
	pointer-events: none;
}

.dm-log :deep(.cv-message:hover .cv-message-actions),
.dm-log :deep(.cv-message:focus-within .cv-message-actions) {
	opacity: 1;
	pointer-events: auto;
}

/* A Components V2 container as Discord draws it in a channel: a raised
   surface with a hairline border, the accent down its start edge, and the
   size of a message's text. A phone's container is as tight as Discord's. */
.dm-log :deep(.discord-v2-container) {
	@apply max-w-190 gap-2 rounded-lg p-3 text-base leading-[1.375] sm:p-4;
	border: 1px solid var(--newt-border);
	background-color: var(--newt-bg-elevated);
}

/* Discord's accent is a straight bar, cut only by the rounded corners, and the
   hairline stops where the bar starts. A thick coloured border would bend into
   the top and bottom edges, and a real border would show as an arc over the
   bar's corner. So the hairline is an inset shadow, and the bar is painted over
   it, with the container's own corners. The padding keeps the 1px border's
   room, and the start edge adds the bar's 3px. */
.dm-log :deep(.discord-v2-container-accented) {
	@apply relative border-0 p-[13px] ps-4 sm:p-[17px] sm:ps-5;
	box-shadow: inset 0 0 0 1px var(--newt-border);
}

.dm-log :deep(.discord-v2-container-accented)::before {
	content: "";
	position: absolute;
	inset: 0;
	border-radius: inherit;
	background-image: linear-gradient(to right, var(--newt-v2-accent) 4px, transparent 4px);
	pointer-events: none;
}

.dm-log :deep(.discord-v2-container-accented:dir(rtl))::before {
	background-image: linear-gradient(to left, var(--newt-v2-accent) 4px, transparent 4px);
}
</style>

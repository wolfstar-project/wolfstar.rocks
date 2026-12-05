<template>
	<div
		role="listitem"
		class="cv-message"
		:data-group-start="showHeader ? 'true' : undefined"
		:data-mentioned="mentioned ? 'true' : undefined"
		:data-selected="selected ? 'true' : undefined"
	>
		<div
			class="wrapper_2i8Bfm zalgo_2i8Bfm"
			:class="compact ? 'compact_2i8Bfm' : 'cozy_2i8Bfm'"
			role="article"
			tabindex="-1"
			:aria-label="ariaLabel"
		>
			<div class="contents_2i8Bfm">
				<template v-if="showHeader">
					<img
						v-if="!compact"
						:src="avatarSrc"
						alt=" "
						aria-hidden="true"
						class="avatar_2i8Bfm"
					/>
					<h3 class="header_2i8Bfm">
						<span v-if="compact && timestamp" class="timestamp_2i8Bfm">
							<time :datetime="isoTimestamp">{{
								compactTimestamp ?? timestamp
							}}</time>
						</span>
						<span class="headerText_2i8Bfm">
							<span class="username_2i8Bfm">{{ author }}</span>
							<slot name="badges"></slot>
						</span>
						<span
							v-if="!compact && timestamp"
							class="timestamp_2i8Bfm timestampInline_2i8Bfm"
						>
							<time :datetime="isoTimestamp">
								<i class="separator_2i8Bfm" aria-hidden="true"> — </i
								>{{ timestamp }}
							</time>
						</span>
					</h3>
				</template>
				<span
					v-else-if="compactTimestamp ?? timestamp"
					class="timestamp_2i8Bfm alt_2i8Bfm timestampVisibleOnHover_2i8Bfm"
					data-slot="timestamp-alt"
				>
					<time :datetime="isoTimestamp">
						<i class="separator_2i8Bfm" aria-hidden="true">[</i
						>{{ compactTimestamp ?? timestamp
						}}<i class="separator_2i8Bfm" aria-hidden="true">]</i>
					</time>
				</span>

				<div v-if="$slots.default" class="markup_ku1OHH messageContent_2i8Bfm">
					<slot></slot>
				</div>
			</div>

			<div v-if="$slots.accessory || reactions.length > 0" class="container_YUQhib">
				<slot name="accessory"></slot>
				<div
					v-if="reactions.length > 0"
					class="reactions_UNkajC"
					role="group"
					:aria-label="reactionsLabel"
				>
					<!-- Read-only counts: a picture with its label, not a button. -->
					<span
						v-for="reaction of reactions"
						:key="reaction.id"
						role="img"
						:aria-label="reaction.label"
						class="reaction_UNkajC reactionInner_UNkajC"
						:class="reaction.active && 'reactionMe_UNkajC'"
					>
						<img
							v-if="reaction.emojiSrc"
							class="emoji"
							:src="reaction.emojiSrc"
							alt=""
							draggable="false"
						/>
						<span v-else class="emoji-text">{{ reaction.emoji }}</span>
						<span
							class="reactionCount_UNkajC"
							:style="{ minWidth: `${countWidth(reaction.count)}px` }"
						>
							{{ reaction.count }}
						</span>
					</span>
				</div>
			</div>

			<div
				v-if="$slots.actions"
				class="cv-message-actions"
				role="toolbar"
				:aria-label="actionsLabel"
			>
				<slot name="actions"></slot>
			</div>
		</div>
	</div>
</template>

<script setup lang="ts">
/** One of a message's reactions, as Discord counts it. */
interface ManaMessageReaction {
	id: string;
	count: number;
	/** What a screen reader says for it, such as "🎉, 12 reactions". */
	label: string;
	/** A Unicode emoji, drawn as text. */
	emoji?: string;
	/** A server emoji's picture, drawn instead of `emoji`. */
	emojiSrc?: string;
	active?: boolean;
}

/**
 * Mana's `MessageItem`: a Discord message, its avatar, header and content.
 * Content goes in the default slot, attachments and embeds in `accessory`,
 * the author's tags in `badges` and hover actions in `actions`. A `grouped`
 * message joins the one above it and shows its time only on hover. `compact`
 * is Discord's compact display: no avatar, the time ahead of the name.
 * Reactions are read-only here.
 */
const {
	author,
	avatarSrc,
	timestamp,
	isoTimestamp,
	compactTimestamp,
	grouped = false,
	compact = false,
	mentioned = false,
	selected = false,
	reactions = [],
	ariaLabel,
	reactionsLabel,
	actionsLabel,
} = defineProps<{
	author: string;
	avatarSrc?: string;
	timestamp?: string;
	isoTimestamp?: string;
	compactTimestamp?: string;
	grouped?: boolean;
	compact?: boolean;
	mentioned?: boolean;
	selected?: boolean;
	reactions?: readonly ManaMessageReaction[];
	ariaLabel?: string;
	reactionsLabel?: string;
	actionsLabel?: string;
}>();

const showHeader = computed(() => !grouped);

/** As Mana's: room for the count's digits, so the pill does not jump as it grows. */
function countWidth(count: number): number {
	return Math.max(1, Math.ceil(Math.log10(Math.max(1, count) + 1))) * 12;
}
</script>

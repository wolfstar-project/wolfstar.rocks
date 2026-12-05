<template>
	<section :class="['mana-user-dock', props.class]" :aria-label="ts('mana.user_area')">
		<!-- What sits behind the row, such as the account's nameplate. -->
		<slot name="backdrop" />
		<div class="mana-user-dock-main">
			<button
				type="button"
				class="mana-user-dock-profile"
				:data-has-roll="hasRoll ? 'true' : undefined"
				@click="emit('profileClick')"
			>
				<!-- Before the text it shows, so the name holds that text (WCAG 2.5.3). -->
				<span v-if="profileLabel" class="sr-only">{{ profileLabel }}</span>
				<span class="mana-user-dock-avatar-wrap">
					<slot name="avatar">
						<span class="mana-user-dock-avatar" aria-hidden="true">
							<img v-if="avatarSrc" :src="avatarSrc" alt="" />
							<template v-else>{{ initials }}</template>
						</span>
					</slot>
					<span
						v-if="status"
						class="mana-user-dock-status-dot"
						:data-status="status"
						aria-hidden="true"
					></span>
				</span>
				<span class="mana-user-dock-identity">
					<span class="mana-user-dock-name mana-user-dock-name-text">
						<slot name="name">{{ name }}</slot>
					</span>
					<span v-if="primarySubtext" class="mana-user-dock-subtext-roll">
						<span class="mana-user-dock-subtext-track">
							<span class="mana-user-dock-subtext-line">{{ primarySubtext }}</span>
							<span v-if="hasRoll" class="mana-user-dock-subtext-line">{{
								username
							}}</span>
						</span>
					</span>
				</span>
			</button>
			<div class="mana-user-dock-controls">
				<slot name="controls" />
			</div>
		</div>
	</section>
</template>

<script setup lang="ts">
/**
 * Mana's `UserDock` block (`packages/svelte/src/lib/blocks/UserDock.svelte`):
 * the signed-in account at the foot of the sidebar, its avatar, name and a
 * line under it, and its controls. The voice strip and the mute and deafen
 * buttons are left out, since the dashboard has no voice; the controls slot
 * takes the buttons it needs, styled with `mana-user-dock-ctrl-btn`.
 *
 * The line under the name is `statusText`, then the username; when both are
 * given, hovering the profile rolls from the first to the second, as Mana's.
 */
type UserDockStatus = "online" | "idle" | "dnd" | "offline";

const props = defineProps<{
	name: string;
	username?: string | undefined;
	statusText?: string | undefined;
	/** Draws the presence dot on the avatar; without it there is none. */
	status?: UserDockStatus | undefined;
	avatarSrc?: string | undefined;
	/** Names the profile button for assistive technology. */
	profileLabel?: string | undefined;
	class?: string | undefined;
}>();

const emit = defineEmits<{ profileClick: [] }>();

const { ts } = useI18n();

const primarySubtext = computed(() => props.statusText ?? props.username);
const hasRoll = computed(
	() => props.statusText !== undefined && !!props.username && props.username !== props.statusText,
);
const initials = computed(() => props.name.slice(0, 2).toUpperCase());
</script>

<style>
@layer mana {
	/* Mana sets the name and the line under it with its Text primitive. */
	.mana-user-dock-name-text {
		font-size: 14px;
		font-weight: 600;
		line-height: 18px;
		color: var(--text-strong);
	}

	.mana-user-dock-subtext-line {
		font-size: 12px;
		color: var(--text-muted);
	}
}
</style>

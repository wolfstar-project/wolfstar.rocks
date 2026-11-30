<template>
	<div ref="card" class="account-card" :class="{ 'account-card--floating': floating }">
		<ManaUserDock
			:name
			:username="username ?? undefined"
			:avatar-src="avatar"
			:profile-label="ts('dashboard.user_settings_for', { name })"
			class="account-dock"
			@profile-click="openPreferences()"
		>
			<!-- The nameplate the account bought on Discord, painted behind it the way
			     Discord does: over its palette's gradient, faded under the name. -->
			<template v-if="nameplate" #backdrop>
				<div class="account-nameplate" :style="nameplateStyle" aria-hidden="true">
					<video
						v-if="animate"
						:src="nameplate.clip"
						:poster="nameplate.still"
						class="account-nameplate-art"
						:style="nameplateArtStyle"
						autoplay
						loop
						muted
						playsinline
					></video>
					<img
						v-else
						:src="nameplate.still"
						alt=""
						class="account-nameplate-art"
						:style="nameplateArtStyle"
					/>
				</div>
			</template>
			<template #avatar>
				<AppUserAvatar :src="avatar" :decoration size="md" avatar-class="account-avatar" />
			</template>
			<template #name>
				<span ref="nameBlock" class="account-name">
					<AppDisplayName :name :styles="nameStyles" class="min-w-0" />
				</span>
			</template>
			<template #controls>
				<button
					type="button"
					class="mana-user-dock-ctrl-btn"
					data-spin-hover="true"
					:aria-label="ts('dashboard.user_preferences')"
					:title="ts('dashboard.user_preferences')"
					@click="openPreferences()"
				>
					<UIcon name="ic:round-settings" class="size-5" aria-hidden="true" />
				</button>
				<button
					type="button"
					class="mana-user-dock-ctrl-btn"
					:aria-label="ts('dashboard.user_sign_out')"
					:title="ts('dashboard.user_sign_out')"
					@click="signOut()"
				>
					<UIcon name="ic:round-logout" class="size-5" aria-hidden="true" />
				</button>
			</template>
		</ManaUserDock>
	</div>
</template>

<script setup lang="ts">
/**
 * The signed-in account at the foot of the dashboard's sidebar, with what it
 * wears on Discord, and the way into the settings and out of the session.
 */
const { floating = false } = defineProps<{
	/**
	 * Lays the card over the server rail and the foot of the sidebar, as the
	 * console design does; otherwise it stays in the flow.
	 */
	floating?: boolean;
}>();

const { ts } = useI18n();
const { signOut } = useUserSession();
const colorMode = useColorMode();
// What the account wears on Discord; animated pieces go still when motion is reduced.
const { animate, avatar, decoration, name, nameStyles, nameplate, username } = useDiscordAccount();

// Discord fades the nameplate to 30% under the avatar and the name, measured
// from the card's edge as they lay out, and tints it with its palette.
const card = useTemplateRef<HTMLElement>("card");
const nameBlock = useTemplateRef<HTMLElement>("nameBlock");
const { left: cardLeft } = useElementBounding(card);
const { right: nameRight } = useElementBounding(nameBlock);
const nameplateStyle = computed(() => {
	const plate = nameplate.value;
	if (!plate) return undefined;
	return {
		background:
			nameplateBackground(plate.palette, colorMode.value === "light" ? "light" : "dark") ??
			undefined,
	};
});
const nameplateArtStyle = computed(() => {
	const mask = nameplateMask(nameRight.value - cardLeft.value);
	return { maskImage: mask, WebkitMaskImage: mask };
});
const { open: openPreferences } = usePreferencesDialog();
</script>

<style scoped>
@reference "@/assets/css/main.css";

/* Mana's UserDock, held off the sidebar's edges, so it reads as the person
   using the dashboard rather than part of the server beside it. */
.account-card {
	@apply relative m-2 shrink-0;
}

/* Over the rail and the sidebar's foot, as wide as both less the margins. The
   widths are the layout's variables, so the card follows every breakpoint. */
.account-card--floating {
	@apply absolute bottom-2 left-2 z-30 m-0;
	width: calc(var(--console-rail-width) + var(--console-sidebar-width) - 1rem);
}

/* The phone's list gives the sidebar the whole width the rail leaves: the card spans it. */
@variant max-sm {
	.account-card--floating {
		width: calc(100% - 1rem);
	}
}

/* Solid: the card floats over the rail and the sidebar, which must not show through it. */
.account-card :deep(.account-dock) {
	@apply relative;
	background-color: var(--console-solid);
	border-color: var(--console-border);
}

.account-card--floating :deep(.account-dock) {
	box-shadow: var(--popover-shadow);
}

/* The row sits over the nameplate. */
.account-card :deep(.mana-user-dock-main) {
	@apply relative;
}

.account-name {
	@apply flex min-w-0;
}

.account-nameplate {
	@apply pointer-events-none absolute inset-0 overflow-hidden;
	border-radius: inherit;
}

.account-nameplate-art {
	@apply h-full w-full object-cover object-right;
}
</style>

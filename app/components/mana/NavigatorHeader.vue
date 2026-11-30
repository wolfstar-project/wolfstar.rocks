<template>
	<component
		:is="as"
		data-mana-component="navigator-header"
		:data-align="align"
		:data-scrolled="scrolled ? 'true' : undefined"
		:data-bordered="bordered ? 'true' : undefined"
		:data-translucent="translucent ? 'true' : undefined"
	>
		<div class="mana-nav-header-side">
			<button
				v-if="back === 'button'"
				type="button"
				class="mana-nav-header-action"
				:aria-label="backName"
				@click="emit('back')"
			>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
					<path
						fill="currentColor"
						:d="leadingAction === 'close' ? CLOSE_PATH : BACK_PATH"
					/>
				</svg>
				<span v-if="backBadge != null" class="mana-nav-header-badge" aria-hidden="true">
					{{ backBadge }}
				</span>
			</button>
			<!-- Looks like the button and does nothing: out of the tab order and hidden. -->
			<span
				v-else-if="back === 'decoration'"
				class="mana-nav-header-action"
				data-decoration="true"
				aria-hidden="true"
			>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none">
					<path
						fill="currentColor"
						:d="leadingAction === 'close' ? CLOSE_PATH : BACK_PATH"
					/>
				</svg>
				<span v-if="backBadge != null" class="mana-nav-header-badge">{{ backBadge }}</span>
			</span>
			<slot name="leading"></slot>
		</div>

		<div class="mana-nav-header-center">
			<slot name="avatar"></slot>
			<div class="mana-nav-header-titles">
				<component
					:is="titleLabel ? 'button' : 'span'"
					v-if="title || $slots.title"
					class="mana-nav-header-title-row"
					v-bind="titleLabel ? { 'type': 'button', 'aria-label': titleLabel } : {}"
					@click="titleLabel && emit('titleClick')"
				>
					<component :is="titleAs" class="mana-nav-header-title">
						<slot name="title">{{ title }}</slot>
					</component>
					<svg
						v-if="titleChevron"
						width="14"
						height="14"
						viewBox="0 0 24 24"
						fill="none"
						aria-hidden="true"
					>
						<path fill="currentColor" :d="CHEVRON_PATH" />
					</svg>
				</component>
				<span v-if="subtitle" class="mana-nav-header-subtitle">
					<span
						v-if="statusDot"
						class="mana-nav-header-status-dot"
						aria-hidden="true"
					></span>
					<span>{{ subtitle }}</span>
				</span>
			</div>
		</div>

		<div class="mana-nav-header-side mana-nav-header-side--end">
			<slot name="trailing"></slot>
		</div>
	</component>
</template>

<script setup lang="ts">
/**
 * Mana's `NavigatorHeader` (`packages/react/src/mobile.tsx`, the playground's
 * "NavigatorHeader & MobileChatInput"): Discord mobile's left-aligned header,
 * with a back or close control and its unread badge, an avatar, a title with
 * an optional chevron, a subtitle with an online dot, and trailing actions.
 *
 * Unlike Mana's, the back control can be a decoration (`back="decoration"`),
 * the title can be a button (`titleLabel` names it, `titleClick` fires), its
 * tag is `titleAs` and the bar's is `as`, so a header drawn inside a page
 * adds no `<h1>` and no landmark.
 * The styles are the component's own, on custom properties a parent may set
 * (`--mana-navigator-*`), so it works outside the dashboard's Mana sheet.
 */
const {
	title,
	subtitle,
	titleChevron = false,
	statusDot = false,
	leadingAction = "back",
	back,
	backBadge,
	backLabel,
	align = "start",
	scrolled = false,
	bordered = false,
	translucent = false,
	titleAs = "h1",
	titleLabel,
	as = "header",
} = defineProps<{
	title?: string | undefined;
	subtitle?: string | undefined;
	titleChevron?: boolean | undefined;
	statusDot?: boolean | undefined;
	leadingAction?: "back" | "close" | undefined;
	/** A working back control, one that only looks like it, or none. */
	back?: "button" | "decoration" | undefined;
	backBadge?: number | string | undefined;
	backLabel?: string | undefined;
	align?: "start" | "center" | undefined;
	scrolled?: boolean | undefined;
	bordered?: boolean | undefined;
	translucent?: boolean | undefined;
	titleAs?: "h1" | "h2" | "span" | undefined;
	/** Makes the title a button with this accessible name. */
	titleLabel?: string | undefined;
	/** A `div` adds no banner landmark, for a header that is part of a picture. */
	as?: "header" | "div" | undefined;
}>();

const emit = defineEmits<{
	back: [];
	titleClick: [];
}>();

const { ts } = useI18n();
const backText = computed(
	() => backLabel ?? ts(leadingAction === "close" ? "mana.close" : "mana.back"),
);

// The badge shows on the button, so its name holds it too (WCAG 2.5.3).
const backName = computed(() =>
	backBadge == null ? backText.value : `${backText.value} ${backBadge}`,
);

const BACK_PATH =
	"M3.3 11.3a1 1 0 0 0 0 1.4l8 8a1 1 0 1 0 1.4-1.4L6.42 13H20a1 1 0 1 0 0-2H6.41l6.3-6.3a1 1 0 0 0-1.42-1.4l-8 8Z";
const CLOSE_PATH =
	"M17.3 18.7a1 1 0 0 0 1.4-1.4L13.42 12l5.3-5.3a1 1 0 0 0-1.42-1.4L12 10.58l-5.3-5.3a1 1 0 0 0-1.4 1.42L10.58 12l-5.3 5.3a1 1 0 1 0 1.42 1.4L12 13.42l5.3 5.3Z";
const CHEVRON_PATH =
	"M9.3 5.3a1 1 0 0 0 0 1.4l5.29 5.3-5.3 5.3a1 1 0 1 0 1.42 1.4l6-6a1 1 0 0 0 0-1.4l-6-6a1 1 0 0 0-1.42 0Z";
</script>

<style>
/*
 * Mana's rules for the header (`discord-mana-ui/css`), in its layer, on
 * custom properties that fall back to Mana's tokens and then to newt/ui's,
 * so the header has its colours inside the dashboard and on any other page.
 */
@layer mana {
	[data-mana-component="navigator-header"] {
		--_nav-background: var(
			--mana-navigator-background,
			var(--background-base-low, var(--newt-bg-base))
		);
		--_nav-text: var(--mana-navigator-text, var(--text-strong, var(--newt-text-primary)));
		--_nav-muted: var(--mana-navigator-muted, var(--text-muted, var(--newt-text-muted)));
		--_nav-icon: var(--mana-navigator-icon, var(--icon-strong, var(--newt-text-primary)));
		--_nav-hover: var(
			--mana-navigator-hover,
			var(--interactive-background-hover, var(--newt-bg-hover))
		);
		--_nav-border: var(--mana-navigator-border, var(--border-subtle, var(--newt-border)));
		--_nav-badge: var(
			--mana-navigator-badge,
			var(--background-feedback-notification, var(--newt-danger))
		);
		--_nav-badge-text: var(--mana-navigator-badge-text, var(--white, var(--newt-on-accent)));
		--_nav-online: var(
			--mana-navigator-online,
			var(--text-feedback-positive, var(--newt-online))
		);

		position: relative;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		min-height: var(--mobile-header-height, 56px);
		padding: var(--mobile-safe-area-top, 0px) 8px 0;
		background: var(--_nav-background);
		color: var(--_nav-text);
		box-sizing: border-box;
		flex-shrink: 0;
		border-bottom: 1px solid transparent;
		transition:
			border-color 160ms ease,
			background-color 160ms ease;
	}

	[data-mana-component="navigator-header"][data-scrolled="true"],
	[data-mana-component="navigator-header"][data-bordered="true"] {
		border-bottom-color: var(--_nav-border);
	}

	[data-mana-component="navigator-header"][data-translucent="true"] {
		background: color-mix(in oklab, var(--_nav-background) 82%, transparent);
		backdrop-filter: blur(16px);
	}

	[data-mana-component="navigator-header"] .mana-nav-header-side {
		display: flex;
		align-items: center;
		gap: 4px;
		flex-shrink: 0;
	}

	[data-mana-component="navigator-header"] .mana-nav-header-side--end {
		justify-content: flex-end;
	}

	[data-mana-component="navigator-header"] .mana-nav-header-action {
		position: relative;
		appearance: none;
		border: none;
		background: transparent;
		color: var(--_nav-icon);
		min-width: 40px;
		height: 40px;
		padding: 0 6px;
		border-radius: 9999px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transition:
			background-color 120ms ease,
			transform 120ms ease;
	}

	[data-mana-component="navigator-header"] .mana-nav-header-action[data-decoration="true"] {
		cursor: default;
	}

	[data-mana-component="navigator-header"]
		.mana-nav-header-action:not([data-decoration="true"]):hover {
		background: var(--_nav-hover);
	}

	[data-mana-component="navigator-header"]
		.mana-nav-header-action:not([data-decoration="true"]):active {
		transform: scale(0.92);
	}

	[data-mana-component="navigator-header"] .mana-nav-header-badge {
		position: absolute;
		bottom: 2px;
		right: 0;
		min-width: 18px;
		height: 16px;
		padding: 0 4px;
		border-radius: 9999px;
		background: var(--_nav-badge);
		color: var(--_nav-badge-text);
		font-size: 10px;
		line-height: 12px;
		font-weight: 700;
		text-align: center;
		box-sizing: border-box;
		border: 2px solid var(--_nav-background);
	}

	[data-mana-component="navigator-header"] .mana-nav-header-center {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
		flex: 1;
		/*
		 * The title truncates, but a min-content pass (a parent sized to its
		 * content) would still count it at full width and widen the page.
		 */
		contain: inline-size;
	}

	[data-mana-component="navigator-header"][data-align="center"] .mana-nav-header-center {
		justify-content: center;
		text-align: center;
	}

	[data-mana-component="navigator-header"] .mana-nav-header-titles {
		display: flex;
		flex-direction: column;
		justify-content: center;
		min-width: 0;
	}

	[data-mana-component="navigator-header"][data-align="center"] .mana-nav-header-titles {
		align-items: center;
	}

	[data-mana-component="navigator-header"] .mana-nav-header-title-row {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-width: 0;
		max-width: 100%;
		padding: 0;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: start;
	}

	[data-mana-component="navigator-header"] button.mana-nav-header-title-row {
		cursor: pointer;
		border-radius: 4px;
	}

	[data-mana-component="navigator-header"] .mana-nav-header-action:focus-visible,
	[data-mana-component="navigator-header"] button.mana-nav-header-title-row:focus-visible {
		outline: 2px solid var(--border-focus, var(--newt-brand));
		outline-offset: 2px;
	}

	[data-mana-component="navigator-header"] .mana-nav-header-title {
		font-size: 20px;
		line-height: 24px;
		font-weight: 600;
		color: var(--_nav-text);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		margin: 0;
	}

	[data-mana-component="navigator-header"] .mana-nav-header-subtitle {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: 12px;
		line-height: 15px;
		color: var(--_nav-muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	[data-mana-component="navigator-header"] .mana-nav-header-status-dot {
		width: 8px;
		height: 8px;
		border-radius: 9999px;
		background: var(--_nav-online);
		flex-shrink: 0;
	}
}
</style>

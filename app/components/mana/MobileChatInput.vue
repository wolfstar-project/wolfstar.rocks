<template>
	<div
		data-mana-component="mobile-chat-input"
		:data-floating="floating ? 'true' : undefined"
		:data-scrim="floating && scrim ? 'true' : undefined"
		role="group"
		:aria-label="label"
	>
		<div class="mana-mobile-chat-pill">
			<slot name="leading">
				<button
					type="button"
					class="mana-mobile-chat-icon-btn"
					:aria-label="ts('mana.add_attachment')"
					:disabled="disabled"
					@click="emit('add')"
				>
					<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
						<path fill="currentColor" :d="PLUS_PATH" />
					</svg>
				</button>
			</slot>
			<slot
				name="input"
				:value="value"
				:setValue="setValue"
				:submit="submit"
				:disabled="disabled"
				:inputProps="inputProps"
			>
				<input
					v-model="value"
					type="text"
					class="mana-mobile-chat-field"
					v-bind="inputProps"
				/>
			</slot>
			<button
				v-if="hasText || !$slots.trailing"
				type="button"
				class="mana-mobile-chat-icon-btn"
				:class="{ 'mana-mobile-chat-send-btn': hasText }"
				:aria-label="ts('mana.send_message')"
				:disabled="!canSend"
				@click="submit"
			>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					aria-hidden="true"
					class="mana-mobile-chat-send-icon"
				>
					<path fill="currentColor" :d="SEND_PATH" />
				</svg>
			</button>
			<slot v-else name="trailing"></slot>
		</div>
	</div>
</template>

<script setup lang="ts">
import type { ManaChatInputAttributes } from "~/utils/mana";

/**
 * Mana's `MobileChatInput` (`packages/react/src/mobile.tsx`): Discord mobile's
 * pill composer, an add button, the field and the send button, which lights
 * up once there is text. `floating` lays it over the messages with a scrim
 * behind it, as Discord's refresh does.
 *
 * Unlike Mana's, the field can be replaced through the `input` slot, which
 * gets the attributes to bind on it (`inputProps`): with `autocomplete` the
 * field is a combobox, Enter sends, Escape and the arrow keys reach their
 * events, for a suggestion list above the composer. `leading` replaces the
 * add button; `trailing` is shown in place of the send button while the field
 * is empty, as Mana's `trailingAccessory`. The styles are the component's own,
 * on custom properties a parent may set (`--mana-chat-input-*`).
 */
const value = defineModel<string>({ default: "" });

const {
	label,
	placeholder,
	disabled = false,
	floating = false,
	scrim = true,
	autocomplete = false,
	ariaControls,
	ariaExpanded,
	ariaActivedescendant,
} = defineProps<{
	/** Names the composer for assistive technology. */
	label: string;
	placeholder?: string | undefined;
	disabled?: boolean | undefined;
	floating?: boolean | undefined;
	/**
	 * Draws the floating composer's scrim. Turn it off while something sits
	 * right above the composer, such as a suggestion list, or the scrim fades it.
	 */
	scrim?: boolean | undefined;
	/** Makes the field a combobox for a suggestion list. */
	autocomplete?: boolean | undefined;
	ariaControls?: string | undefined;
	ariaExpanded?: boolean | undefined;
	ariaActivedescendant?: string | undefined;
}>();

const emit = defineEmits<{
	submit: [value: string];
	escape: [];
	/** Arrow keys, for a suggestion list above the composer. */
	navigate: [direction: "up" | "down"];
	add: [];
}>();

const { ts } = useI18n();

const hasText = computed(() => value.value.trim().length > 0);
const canSend = computed(() => !disabled && hasText.value);

function setValue(next: string) {
	value.value = next;
}

function submit() {
	if (!canSend.value) return;
	emit("submit", value.value);
}

function onKeydown(event: KeyboardEvent) {
	switch (event.key) {
		case "Enter":
			if (event.shiftKey || event.isComposing) return;
			event.preventDefault();
			submit();
			return;
		case "Escape":
			event.preventDefault();
			emit("escape");
			return;
		case "ArrowUp":
		case "ArrowDown":
			if (!autocomplete) return;
			event.preventDefault();
			emit("navigate", event.key === "ArrowUp" ? "up" : "down");
	}
}

const inputProps = computed<ManaChatInputAttributes>(() => {
	const text = placeholder ?? label;
	return {
		"placeholder": text,
		"aria-label": text,
		"role": autocomplete ? "combobox" : undefined,
		"autocomplete": autocomplete ? "off" : undefined,
		"aria-controls": autocomplete ? ariaControls : undefined,
		"aria-expanded": autocomplete ? ariaExpanded : undefined,
		"aria-activedescendant": autocomplete ? ariaActivedescendant : undefined,
		"disabled": disabled,
		"spellcheck": false,
		onKeydown,
	};
});

const PLUS_PATH =
	"M13 6a1 1 0 1 0-2 0v5H6a1 1 0 1 0 0 2h5v5a1 1 0 1 0 2 0v-5h5a1 1 0 1 0 0-2h-5V6Z";
const SEND_PATH = "M2.01 21 23 12 2.01 3 2 10l15 2-15 2 .01 7Z";
</script>

<style>
/*
 * Mana's rules for the composer (`discord-mana-ui/css`), in its layer, on
 * custom properties that fall back to Mana's tokens and then to newt/ui's,
 * so it has its colours inside the dashboard and on any other page.
 */
@layer mana {
	[data-mana-component="mobile-chat-input"] {
		--_chat-pill: var(
			--mana-chat-input-background,
			var(--background-surface-higher, var(--newt-bg-input))
		);
		--_chat-border: var(--mana-chat-input-border, var(--border-subtle, var(--newt-border)));
		--_chat-focus: var(--mana-chat-input-focus, var(--border-focus, var(--newt-brand)));
		--_chat-scrim: var(
			--mana-chat-input-scrim,
			var(--background-base-lower, var(--newt-bg-base))
		);
		--_chat-text: var(--mana-chat-input-text, var(--text-default, var(--newt-text-primary)));
		--_chat-placeholder: var(
			--mana-chat-input-placeholder,
			var(--input-placeholder-text-default, var(--newt-text-muted))
		);
		--_chat-icon: var(
			--mana-chat-input-icon,
			var(--interactive-icon-default, var(--newt-text-muted))
		);
		--_chat-icon-hover: var(
			--mana-chat-input-icon-hover,
			var(--interactive-icon-hover, var(--newt-text-primary))
		);
		--_chat-hover: var(
			--mana-chat-input-hover,
			var(--interactive-background-hover, var(--newt-bg-hover))
		);
		--_chat-send: var(
			--mana-chat-input-send,
			var(--control-primary-background-default, var(--newt-brand))
		);
		--_chat-send-hover: var(
			--mana-chat-input-send-hover,
			var(--control-primary-background-hover, var(--newt-brand-hover))
		);
		--_chat-send-text: var(
			--mana-chat-input-send-text,
			var(--control-primary-text-default, var(--newt-on-accent))
		);
		--_chat-shadow: var(
			--mana-chat-input-shadow,
			var(--shadow-mobile-chatinput, var(--newt-shadow-elevation-low))
		);

		display: flex;
		flex-direction: column;
		width: 100%;
		padding: 8px 16px calc(8px + var(--mobile-safe-area-bottom, 0px));
		box-sizing: border-box;
		gap: 6px;
		flex-shrink: 0;
	}

	[data-mana-component="mobile-chat-input"][data-floating="true"] {
		position: relative;
		padding: 0 16px calc(16px + var(--mobile-safe-area-bottom, 0px));
	}

	/* A 56px scrim fades the messages out behind the floating input. */
	[data-mana-component="mobile-chat-input"][data-scrim="true"]::before {
		content: "";
		position: absolute;
		inset: -56px 0 0;
		background: linear-gradient(to bottom, transparent, var(--_chat-scrim));
		pointer-events: none;
	}

	[data-mana-component="mobile-chat-input"][data-floating="true"] > * {
		position: relative;
	}

	[data-mana-component="mobile-chat-input"] .mana-mobile-chat-pill {
		width: 100%;
		min-height: 48px;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 4px 8px;
		border-radius: var(--mobile-chat-input-radius, 8px);
		background: var(--_chat-pill);
		border: 1px solid var(--_chat-border);
		box-sizing: border-box;
		transition: border-color 140ms ease;
	}

	[data-mana-component="mobile-chat-input"][data-floating="true"] .mana-mobile-chat-pill {
		padding: 10px;
		gap: 8px;
		border-radius: 16px;
		box-shadow: var(--_chat-shadow);
	}

	[data-mana-component="mobile-chat-input"] .mana-mobile-chat-pill:focus-within {
		border-color: var(--_chat-focus);
	}

	[data-mana-component="mobile-chat-input"] .mana-mobile-chat-icon-btn {
		appearance: none;
		border: none;
		width: 32px;
		height: 32px;
		padding: 0;
		border-radius: var(--mobile-button-radius, 8px);
		background: transparent;
		color: var(--_chat-icon);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		flex-shrink: 0;
		-webkit-tap-highlight-color: transparent;
		transition:
			background-color 120ms ease,
			transform 120ms ease,
			color 120ms ease;
	}

	[data-mana-component="mobile-chat-input"] .mana-mobile-chat-icon-btn:disabled {
		cursor: default;
	}

	[data-mana-component="mobile-chat-input"] .mana-mobile-chat-icon-btn:hover:not(:disabled) {
		background: var(--_chat-hover);
		color: var(--_chat-icon-hover);
	}

	[data-mana-component="mobile-chat-input"] .mana-mobile-chat-icon-btn:active:not(:disabled) {
		transform: scale(0.92);
	}

	[data-mana-component="mobile-chat-input"] .mana-mobile-chat-icon-btn:focus-visible {
		outline: 2px solid var(--_chat-focus);
		outline-offset: 2px;
	}

	[data-mana-component="mobile-chat-input"] .mana-mobile-chat-icon-btn svg {
		width: 20px;
		height: 20px;
	}

	[data-mana-component="mobile-chat-input"]
		.mana-mobile-chat-icon-btn
		.mana-mobile-chat-send-icon {
		width: 16px;
		height: 16px;
	}

	[data-mana-component="mobile-chat-input"] .mana-mobile-chat-send-btn {
		height: 36px;
		background: var(--_chat-send);
		color: var(--_chat-send-text);
	}

	[data-mana-component="mobile-chat-input"] .mana-mobile-chat-send-btn:hover:not(:disabled) {
		background: var(--_chat-send-hover);
		color: var(--_chat-send-text);
	}

	[data-mana-component="mobile-chat-input"] .mana-mobile-chat-field {
		flex: 1 1 auto;
		min-width: 0;
		border: none;
		background: transparent;
		color: var(--_chat-text);
		font: inherit;
		font-size: 15px;
		line-height: 20px;
		outline: none;
		padding: 6px 4px;
		/* A long channel name ends on an ellipsis, as on Discord, not cut mid-letter. */
		text-overflow: ellipsis;
	}

	[data-mana-component="mobile-chat-input"] .mana-mobile-chat-field::placeholder {
		color: var(--_chat-placeholder);
		opacity: 1;
	}
}
</style>

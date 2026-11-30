<template>
	<!-- On a phone, Mana's pill composer, floating over the messages. -->
	<ManaMobileChatInput
		v-if="narrow"
		v-model="modelValue"
		floating
		:scrim="!ariaExpanded && !appsOpen"
		class="discord-message-composer font-whitney"
		:label="labels.group(channelName)"
		:placeholder="placeholder ?? labels.placeholder(channelName)"
		:autocomplete="autocomplete"
		:aria-controls="ariaControls"
		:aria-expanded="ariaExpanded"
		:aria-activedescendant="ariaActivedescendant"
		@submit="emit('submit')"
		@escape="emit('escape')"
		@navigate="emit('navigate', $event)"
	>
		<template #leading>
			<!-- The showcase attaches nothing, so the add control is decoration. -->
			<button v-bind="DECORATION" class="mana-mobile-chat-icon-btn">
				<UIcon name="discord:plus" class="size-5" />
			</button>
			<!-- Discord's phone bar folds the apps away while there is text. -->
			<button
				v-if="!hasValue || appsOpen"
				v-bind="appsButton"
				class="mana-mobile-chat-icon-btn"
			>
				<UIcon :name="appsIcon" class="size-5" aria-hidden="true" />
			</button>
		</template>

		<template v-if="slots.input" #input="field">
			<slot name="input" v-bind="field" />
		</template>

		<!-- The emoji stays until there is something to send. The showcase is a text chat, so no microphone. -->
		<template #trailing>
			<button
				v-for="icon of MOBILE_TRAILING"
				:key="icon"
				v-bind="DECORATION"
				class="mana-mobile-chat-icon-btn"
			>
				<UIcon :name="icon" class="size-5" />
			</button>
		</template>
	</ManaMobileChatInput>

	<MessageComposer
		v-else
		v-model="modelValue"
		class="discord-message-composer mx-4 font-whitney max-md:mx-0 max-md:rounded-none"
		:channel-name="channelName"
		:placeholder="placeholder"
		:autocomplete="autocomplete"
		:aria-controls="ariaControls"
		:aria-expanded="ariaExpanded"
		:aria-activedescendant="ariaActivedescendant"
		layout="default"
		:show-add="false"
		:labels="labels"
		@submit="emit('submit')"
		@escape="emit('escape')"
		@navigate="emit('navigate', $event)"
	>
		<template #leading>
			<!-- The showcase attaches nothing, so the add control is decoration. -->
			<button v-bind="DECORATION" :class="inFieldButton">
				<UIcon name="ph:plus-circle-fill" class="size-6" />
			</button>
		</template>

		<template v-if="slots.input" #input="field">
			<slot name="input" v-bind="field" />
		</template>

		<template #actions>
			<button
				v-for="icon of DESKTOP_DECORATIONS"
				:key="icon"
				v-bind="DECORATION"
				:class="[inFieldButton, 'max-md:hidden']"
			>
				<UIcon :name="icon" class="size-6" />
			</button>
			<button v-bind="appsButton" :class="inFieldButton">
				<UIcon :name="appsIcon" class="size-6" aria-hidden="true" />
			</button>
		</template>
	</MessageComposer>
</template>

<script lang="ts">
import type { VNode } from "vue";
import type { MessageComposerInputProps } from "~/components/ui/message-composer";

interface MessageComposerProps {
	channelName: string;
	placeholder?: string;
	/** When true, the input acts as a combobox for slash-command autocomplete. */
	autocomplete?: boolean;
	ariaControls?: string;
	ariaExpanded?: boolean;
	ariaActivedescendant?: string;
	/** When true, the apps control shows a close (X) glyph. */
	appsOpen?: boolean;
	/** Fixes the layout. Without it, the composer is narrow below Tailwind's `md`. */
	layout?: "default" | "narrow";
}

interface MessageComposerSlots {
	/**
	 * Replaces the built-in input, e.g. with a field that draws a composed slash
	 * command. Bind `inputProps` on the field to keep its name, its combobox
	 * attributes and its keys.
	 */
	input?(props: MessageComposerInputProps): VNode[];
}

/** Chrome that only looks like Discord's: hidden from screen readers and out of the tab order. */
const DECORATION = {
	"type": "button",
	"class": "discord-message-composer-action",
	"aria-hidden": "true",
	"tabindex": -1,
} as const;

/** Desktop toolbar order matches Discord: gift, GIF, sticker, emoji, then apps. */
const DESKTOP_DECORATIONS = [
	"discord:gift",
	"discord:gif",
	"discord:sticker",
	"discord:emoji",
] as const;

/** On a phone, the emoji sits beside the field until there is text. */
const MOBILE_TRAILING = ["discord:emoji"] as const;

interface MessageComposerEmits {
	openApps: [];
	submit: [];
	escape: [];
	navigate: [direction: "up" | "down"];
}
</script>

<script setup lang="ts">
import type { MessageComposerLabels } from "~/components/ui/message-composer";
import { MessageComposer, messageComposerButtonVariants } from "~/components/ui/message-composer";

const { ts } = useI18n();
const slots = defineSlots<MessageComposerSlots>();
const {
	channelName,
	placeholder,
	autocomplete = false,
	ariaControls,
	ariaExpanded,
	ariaActivedescendant,
	appsOpen = false,
	layout,
} = defineProps<MessageComposerProps>();

const modelValue = defineModel<string>({ default: "" });

const emit = defineEmits<MessageComposerEmits>();

// It stays false until the component mounts, so the server and the first
// client render agree, and a phone switches to the narrow bar after hydration.
// `useMediaQuery` alone already matches on the first client render: hydration
// then meets the wide bar's element and keeps it, with the narrow bar's
// children and none of its attributes, so the bar shows unstyled.
const isMounted = useMounted();
const matchesPhone = useMediaQuery("(max-width: 767.98px)");
const isPhone = computed(() => isMounted.value && matchesPhone.value);
const resolvedLayout = computed(() => layout ?? (isPhone.value ? "narrow" : "default"));
const narrow = computed(() => resolvedLayout.value === "narrow");

const labels = computed((): Pick<MessageComposerLabels, "group" | "placeholder" | "send"> => ({
	group: (channel) => ts("discord.composer.label", { channel }),
	placeholder: (channel) => ts("discord.composer.placeholder", { channel }),
	send: ts("discord.composer.send"),
}));

const hasValue = computed(() => modelValue.value.trim().length > 0);

const inFieldButton = messageComposerButtonVariants();

/** The one working control: it toggles the App Launcher. */
const appsButton = computed(() => {
	const label = ts(appsOpen ? "discord.composer.close_apps" : "discord.composer.open_apps");
	return {
		"type": "button",
		"class": "discord-message-composer-action",
		"aria-label": label,
		"title": label,
		"onClick": () => emit("openApps"),
	} as const;
});
const appsIcon = computed(() => (appsOpen ? "ph:x-bold" : "discord:apps"));
</script>

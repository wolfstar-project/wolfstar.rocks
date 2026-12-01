<template>
	<SlashCommandSuggestion
		class="discord-slash-command-suggestion"
		:class="{ 'discord-slash-command-suggestion-disabled': disabled }"
		:name
		:description
		:app-label="resolvedAppLabel"
		:active
		:disabled
		:tabindex="disabled ? -1 : 0"
		@click="select()"
		@keydown.enter.prevent="select()"
		@keydown.space.prevent="select()"
	>
		<template v-if="icon" #icon>
			<DiscordChatInputCommandAppIcon :app size="row" />
		</template>
	</SlashCommandSuggestion>
</template>

<script lang="ts">
interface SlashCommandSuggestionProps {
	active?: boolean;
	app?: SlashCommandAppName;
	/** Overrides the registry label, e.g. "WolfStar Beta" for a beta build. */
	appLabel?: string;
	description?: string;
	/** Draws the app's icon. Rows under the app's own heading leave it out, as Discord does. */
	icon?: boolean;
	/** Renders the row as a non-selectable listbox option (third-party apps in the mock menu). */
	disabled?: boolean;
	name: string;
}

interface SlashCommandSuggestionEmits {
	select: [];
}
</script>

<script setup lang="ts">
import { SlashCommandSuggestion } from "~/components/ui/slash-command-suggestions";

const {
	active = false,
	app = "wolfstar",
	appLabel,
	description,
	disabled = false,
	icon = true,
	name,
} = defineProps<SlashCommandSuggestionProps>();

const resolvedAppLabel = computed(() => appLabel ?? SlashCommandApps[app].label);

const emit = defineEmits<SlashCommandSuggestionEmits>();

function select() {
	if (disabled) return;
	emit("select");
}
</script>

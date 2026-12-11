<template>
	<!--
		Drawn here, not with newt/ui's `SlashCommandSuggestion`: Discord's row
		has no space after the slash, a medium title, and no icon under an app's
		own heading, which the part cannot do. In a picker narrower than 480px
		the app name moves beside the command name and the description takes the
		full width under them, on up to two lines.
	-->
	<div
		role="option"
		class="discord-slash-command-suggestion grid min-h-14 items-center gap-3 rounded-[var(--newt-radius-md)] px-2 py-1.5 data-[state=active]:bg-newt-bg-active @max-[480px]:gap-x-2 @max-[480px]:gap-y-0.5"
		:class="[
			icon ? 'grid-cols-[auto_minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,1fr)_auto]',
			disabled
				? 'discord-slash-command-suggestion-disabled cursor-default opacity-60'
				: 'cursor-pointer hover:bg-newt-bg-hover',
		]"
		:aria-selected="active"
		:aria-disabled="disabled || undefined"
		:data-state="active ? 'active' : 'inactive'"
		:tabindex="disabled ? -1 : 0"
		@click="select()"
		@keydown.enter.prevent="select()"
		@keydown.space.prevent="select()"
	>
		<DiscordChatInputCommandAppIcon v-if="icon" :app size="row" />
		<div class="flex min-w-0 flex-col gap-0.5 @max-[480px]:contents">
			<span
				class="discord-slash-command-name text-base leading-tight font-medium text-newt-text-primary @max-[480px]:row-start-1"
				:class="icon ? '@max-[480px]:col-start-2' : '@max-[480px]:col-start-1'"
			>
				/{{ name }}
			</span>
			<span
				v-if="description"
				class="truncate text-xs leading-snug text-newt-text-secondary @max-[480px]:row-start-2 @max-[480px]:line-clamp-2 @max-[480px]:whitespace-normal"
				:class="icon ? '@max-[480px]:col-[2/-1]' : '@max-[480px]:col-[1/-1]'"
			>
				{{ description }}
			</span>
		</div>
		<span
			v-if="resolvedAppLabel"
			class="shrink-0 text-xs text-newt-text-secondary @max-[480px]:row-start-1"
			:class="icon ? '@max-[480px]:col-start-3' : '@max-[480px]:col-start-2'"
		>
			{{ resolvedAppLabel }}
		</span>
	</div>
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

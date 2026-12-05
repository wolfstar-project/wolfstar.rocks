<template>
	<div class="mx-auto w-full max-w-250">
		<SurfaceCard padding="none" class="staryl-showcase-card overflow-hidden shadow-glow">
			<div class="staryl-discord-shell">
				<DiscordChannelHeader
					:name="CHANNEL_NAME"
					type="text"
					:topic="channelTopic"
					:search-placeholder="ts('marketing.staryl.showcase.search_placeholder')"
					:online-count="0"
				/>

				<div class="staryl-discord-workspace">
					<div
						class="staryl-discord-main"
						:class="{ 'staryl-discord-main-picker-open': showCommandPicker }"
					>
						<DiscordChat
							:channel-name="CHANNEL_NAME"
							:date="channelDateLabel"
							:date-time="channelDateTime"
							:topic="channelTopic"
							:messages="chatMessages"
						>
							<template #message="{ message }">
								<DiscordMessage
									:name="message.author"
									:timestamp="message.timestamp"
									ephemeral
									:reply="{
										kind: 'command',
										user: activeCommand.invoker,
										commandName: activeCommand.name,
										subcommandGroup: activeCommand.subcommandGroup,
										subcommand: activeCommand.subcommand,
									}"
								>
									<!-- `/settings` answers with its menu, made of components (Components V2). -->
									<div
										v-if="activeCommand.response.type === 'settings'"
										class="staryl-setup-menu"
									>
										<DiscordV2Container>
											<h3 class="staryl-setup-heading">
												{{ activeCommand.response.heading }}
											</h3>
											<DiscordV2TextDisplay
												>{{ activeCommand.response.intro }}{{ "\n"
												}}<strong>{{
													activeCommand.response.countLabel
												}}</strong>
												{{ activeCommand.response.count }}{{ "\n"
												}}{{
													activeCommand.response.hint
												}}</DiscordV2TextDisplay
											>
											<DiscordActionRow>
												<DiscordStringSelectMenu
													:options="[]"
													disabled
													:placeholder="
														activeCommand.response.placeholder
													"
													:aria-label="activeCommand.response.placeholder"
												/>
											</DiscordActionRow>
										</DiscordV2Container>
									</div>
									<DiscordEmbed
										v-else-if="activeCommand.response.type === 'embed'"
										:title="activeCommand.response.title"
									>
										<span
											v-for="line of activeCommand.response.lines"
											:key="line"
										>
											{{ line }}<br />
										</span>
									</DiscordEmbed>
									<p v-else class="staryl-command-response">
										{{ activeCommand.response.content }}
									</p>
								</DiscordMessage>
							</template>
						</DiscordChat>

						<div
							class="staryl-command-picker"
							:class="{ 'staryl-command-picker-picking': showCommandPicker }"
						>
							<DiscordChatInputCommandSuggestions
								v-if="showCommandPicker"
								id="staryl-slash-suggestions"
								:prefix="activeSearchPrefix"
							>
								<template #frequently-used>
									<DiscordChatInputCommandSuggestion
										v-for="command of filteredCommands"
										:id="suggestionOptionId(command)"
										:key="commandDisplayName(command)"
										:name="commandDisplayName(command)"
										:description="command.description"
										app="staryl"
										:active="isSuggestionActive(command)"
										@select="executeCommand(command)"
									/>
								</template>

								<template v-if="matchedCommand" #matched>
									<DiscordChatInputCommandMatched
										:name="matchedCommand.name"
										:subcommand-group="matchedCommand.subcommandGroup"
										:subcommand="matchedCommand.subcommand"
										:options="matchedCommand.options"
										active
										@select="executeCommand(matchedCommand)"
									/>
								</template>
							</DiscordChatInputCommandSuggestions>

							<DiscordChatMessageComposer
								v-model="composerText"
								:channel-name="CHANNEL_NAME"
								:placeholder="composerLabel"
								autocomplete
								:aria-controls="
									showCommandPicker ? 'staryl-slash-suggestions' : undefined
								"
								:aria-expanded="showCommandPicker"
								:aria-activedescendant="activeDescendantId"
								@submit="onComposerSubmit"
								@escape="onComposerEscape"
								@navigate="onComposerNavigate"
							>
								<!-- `inputProps` carry the name, the combobox attributes and the keys. -->
								<template #input="{ inputProps }">
									<div class="staryl-composer-slash-field">
										<DiscordChatInputCommand
											v-if="matchedCommand"
											class="staryl-composer-slash-composed"
											:name="matchedCommand.name"
											:subcommand-group="matchedCommand.subcommandGroup"
											:subcommand="matchedCommand.subcommand"
											:options="matchedCommand.options"
										/>
										<input
											v-model="composerText"
											type="text"
											v-bind="inputProps"
											class="discord-message-composer-input w-full min-w-0 flex-1 text-ellipsis outline-none"
											:class="{
												'staryl-composer-slash-mirror': matchedCommand,
											}"
										/>
									</div>
								</template>
							</DiscordChatMessageComposer>
						</div>
					</div>
				</div>
			</div>
		</SurfaceCard>
	</div>
</template>

<script setup lang="ts">
import type { SlashCommandOption } from "#shared/types/chat-input-command";
import type { DiscordChatMessage } from "~/types/discord";
interface StarylShowcaseCommand {
	name: string;
	subcommandGroup?: string;
	subcommand?: string;
	description: string;
	invoker: ProfileName;
	options: SlashCommandOption[];
	response:
		| { type: "embed"; title: string; lines: string[] }
		| { type: "text"; content: string }
		| {
				type: "settings";
				heading: string;
				intro: string;
				countLabel: string;
				count: number;
				hint: string;
				placeholder: string;
		  };
}

const { ts } = useI18n();

const CHANNEL_NAME = "staryl-notifications";

const channelTopic = computed(() => ts("marketing.staryl.showcase.channel_topic"));
const composerLabel = computed(() =>
	ts("marketing.staryl.showcase.composer_placeholder", { channel: CHANNEL_NAME }),
);

const twitchOptions = computed<SlashCommandOption[]>(() => [
	{ name: "streamer", value: "stella" },
	{ name: "channel", value: `#${CHANNEL_NAME}` },
	{ name: "event", value: "Stream goes live", focused: true },
]);

const feedOptions = computed<SlashCommandOption[]>(() => [
	{ name: "target", value: "https://wolfstar.rocks/blog/rss.xml" },
	{ name: "channel", value: `#${CHANNEL_NAME}` },
	{ name: "keywords", value: "release, update", focused: true },
]);

const accountOptions = computed<SlashCommandOption[]>(() => [
	{ name: "target", value: "stella.wolfstar.rocks" },
	{ name: "channel", value: `#${CHANNEL_NAME}` },
	{ name: "exclude_replies", value: "True", focused: true },
]);

// The commands Staryl registers (staryl, `src/commands`), with the replies the
// bot sends in English (`src/locales/en-US/commands`).
const starylCommands = computed<StarylShowcaseCommand[]>(() => [
	{
		name: "settings",
		description: ts("marketing.staryl.showcase.settings_description"),
		invoker: "redstar",
		options: [],
		response: {
			type: "settings",
			heading: ts("marketing.staryl.showcase.settings_heading"),
			intro: ts("marketing.staryl.showcase.settings_intro"),
			countLabel: ts("marketing.staryl.showcase.settings_count"),
			// The two subscriptions `/subscriptions twitch show` lists.
			count: 2,
			hint: ts("marketing.staryl.showcase.settings_hint"),
			placeholder: ts("marketing.staryl.showcase.settings_placeholder"),
		},
	},
	{
		name: "subscriptions",
		subcommandGroup: "twitch",
		subcommand: "add",
		description: ts("marketing.staryl.showcase.add_description"),
		invoker: "redstar",
		options: twitchOptions.value,
		response: {
			type: "text",
			content: ts("marketing.staryl.showcase.add_response"),
		},
	},
	{
		name: "subscriptions",
		subcommandGroup: "rss",
		subcommand: "add",
		description: ts("marketing.staryl.showcase.social_add_description"),
		invoker: "redstar",
		options: feedOptions.value,
		response: {
			type: "text",
			content: ts("marketing.staryl.showcase.rss_add_response"),
		},
	},
	{
		name: "subscriptions",
		subcommandGroup: "bluesky",
		subcommand: "add",
		description: ts("marketing.staryl.showcase.social_add_description"),
		invoker: "redstar",
		options: accountOptions.value,
		response: {
			type: "text",
			content: ts("marketing.staryl.showcase.bluesky_add_response"),
		},
	},
	{
		name: "subscriptions",
		subcommandGroup: "twitch",
		subcommand: "remove",
		description: ts("marketing.staryl.showcase.remove_description"),
		invoker: "redstar",
		options: twitchOptions.value,
		response: {
			type: "text",
			content: ts("marketing.staryl.showcase.remove_response"),
		},
	},
	{
		name: "subscriptions",
		subcommandGroup: "twitch",
		subcommand: "reset",
		description: ts("marketing.staryl.showcase.reset_description"),
		invoker: "redstar",
		options: [],
		response: {
			type: "text",
			content: ts("marketing.staryl.showcase.reset_response"),
		},
	},
	{
		name: "subscriptions",
		subcommandGroup: "twitch",
		subcommand: "show",
		description: ts("marketing.staryl.showcase.show_description"),
		invoker: "redstar",
		options: [],
		response: {
			type: "embed",
			title: ts("marketing.staryl.showcase.show_embed_title"),
			lines: [
				ts("marketing.staryl.showcase.show_embed_online"),
				ts("marketing.staryl.showcase.show_embed_offline"),
			],
		},
	},
	{
		name: "subscriptions",
		subcommandGroup: "twitch",
		subcommand: "test",
		description: ts("marketing.staryl.showcase.test_description"),
		invoker: "redstar",
		options: twitchOptions.value,
		response: {
			type: "text",
			content: ts("marketing.staryl.showcase.test_response"),
		},
	},
]);

type StarylCommand = StarylShowcaseCommand;

const selectedCommandIndex = ref(0);
const highlightedIndex = ref(0);
const timestamp = ref(0);
/** Start empty so SSR and mobile hydrate idle; desktop arms `/` on mount. */
const composerText = ref("");

const channelNow = new Date();
const { locale: appLocale } = useAppLocale();
// The channel's first day, in the language on screen.
const channelDateLabel = computed(() =>
	new Intl.DateTimeFormat(appLocale.value, {
		month: "long",
		day: "numeric",
		year: "numeric",
	}).format(channelNow),
);
const channelDateTime = [
	String(channelNow.getFullYear()),
	String(channelNow.getMonth() + 1).padStart(2, "0"),
	String(channelNow.getDate()).padStart(2, "0"),
].join("-");

const showCommandPicker = computed(() => composerText.value.startsWith("/"));

const slashQuery = computed(() => {
	if (!composerText.value.startsWith("/")) return "";
	return composerText.value.slice(1).trimStart().toLowerCase();
});

const activeCommand = computed(
	() => starylCommands.value[selectedCommandIndex.value] ?? starylCommands.value[0]!,
);

const chatMessages = computed<DiscordChatMessage[]>(() => {
	const command = activeCommand.value;
	return [
		{
			id: `response-${commandDisplayName(command).replaceAll(" ", "-")}`,
			author: "staryl",
			timestamp: ts("marketing.staryl.showcase.timestamp"),
		},
	];
});

const activeSearchPrefix = computed(() =>
	composerText.value.startsWith("/") ? composerText.value : "/",
);

function commandDisplayName(command: StarylCommand) {
	return formatSlashCommandDisplayName(toSlashCommandDisplayInput(command));
}

function matchesSlashQuery(displayName: string, query: string) {
	if (!query) return true;
	return displayName.toLowerCase().startsWith(query);
}

const filteredCommands = computed(() =>
	starylCommands.value.filter((command) =>
		matchesSlashQuery(commandDisplayName(command), slashQuery.value),
	),
);

const matchedCommand = computed(() => {
	const query = slashQuery.value;
	if (!query) return undefined;

	const exact = filteredCommands.value.find(
		(command) => commandDisplayName(command).toLowerCase() === query,
	);
	if (exact) return exact;

	if (filteredCommands.value.length === 1) return filteredCommands.value[0];

	return undefined;
});

/** Keyed on the full command path — `name` alone is ambiguous across subcommands. */
function suggestionOptionId(command: StarylCommand) {
	return `staryl-slash-option-${commandDisplayName(command).replace(/\s+/g, "-")}`;
}

const activeDescendantId = computed(() => {
	if (!showCommandPicker.value) return undefined;
	const command = filteredCommands.value[highlightedIndex.value];
	return command ? suggestionOptionId(command) : undefined;
});

function isSuggestionActive(command: StarylCommand) {
	const highlighted = filteredCommands.value[highlightedIndex.value];
	if (highlighted) return highlighted === command;
	return activeCommand.value === command;
}

function executeCommand(command: StarylCommand) {
	const index = starylCommands.value.indexOf(command);
	if (index === -1) return;

	selectedCommandIndex.value = index;
	highlightedIndex.value = 0;
	composerText.value = "";
}

function armCommand(command: StarylCommand) {
	composerText.value = `/${commandDisplayName(command)}`;
}

function onComposerSubmit() {
	if (!composerText.value.startsWith("/")) return;

	if (matchedCommand.value) {
		executeCommand(matchedCommand.value);
		return;
	}

	const highlighted = filteredCommands.value[highlightedIndex.value];
	if (highlighted) armCommand(highlighted);
}

function onComposerEscape() {
	composerText.value = "";
	highlightedIndex.value = 0;

	const active = document.activeElement;
	if (
		active instanceof HTMLInputElement &&
		active.classList.contains("discord-message-composer-input")
	) {
		active.blur();
	}
}

function onComposerNavigate(direction: "up" | "down") {
	const total = filteredCommands.value.length;
	if (total === 0) return;

	if (direction === "down") {
		highlightedIndex.value = (highlightedIndex.value + 1) % total;
		return;
	}

	highlightedIndex.value = (highlightedIndex.value - 1 + total) % total;
}

watch(slashQuery, () => {
	highlightedIndex.value = 0;
});

watch(filteredCommands, (commands) => {
	if (highlightedIndex.value >= commands.length) {
		highlightedIndex.value = Math.max(0, commands.length - 1);
	}
});

onMounted(() => {
	timestamp.value = Date.now();
	if (!window.matchMedia("(max-width: 767.98px)").matches) {
		composerText.value = "/";
	}
});
</script>

<style scoped>
@reference "@/assets/css/main.css";

/* SurfaceCard defaults to theme --color-base-300; draw it in Discord's channel colour instead. */
:deep(.staryl-showcase-card.home-surface-card) {
	background-color: var(--discord-chrome);
	border-color: var(--discord-chrome-border);
}

.staryl-discord-shell {
	/*
	 * Discord's desktop surfaces in the page's theme (Light, Ash, Dark or Onyx;
	 * see the `--discord-*` tokens in main.css). Hovers are the text colour at
	 * a low alpha, so they darken on Light and lighten on the others.
	 */
	--staryl-discord-chrome: var(--discord-chrome);
	--staryl-discord-sidebar: var(--discord-sidebar);
	--staryl-discord-server: var(--discord-server);
	--staryl-discord-composer: var(--discord-composer);
	--staryl-discord-composer-muted: var(--discord-chrome-muted);
	--staryl-discord-composer-text: var(--discord-chrome-text);
	--staryl-discord-header-edge: var(--discord-chrome-edge);
	--staryl-discord-message-hover: oklch(from var(--discord-chrome-text) l c h / 0.03);
	--staryl-discord-primary-text: var(--discord-chrome-text);
	--staryl-discord-muted-text: var(--discord-chrome-muted);

	/* The same palette for the newt/ui parts, which read these tokens. */
	--newt-text-primary: var(--staryl-discord-primary-text);
	--newt-text-muted: var(--staryl-discord-muted-text);
	--newt-bg-input: var(--staryl-discord-composer);

	/* And for Mana's phone header and composer. */
	--mana-navigator-background: var(--staryl-discord-chrome);
	--mana-navigator-border: var(--staryl-discord-server);
	--mana-chat-input-background: var(--staryl-discord-composer);
	--mana-chat-input-scrim: var(--staryl-discord-chrome);
	--mana-chat-input-text: var(--staryl-discord-composer-text);
	--mana-chat-input-placeholder: var(--staryl-discord-composer-muted);
	--mana-chat-input-icon: var(--staryl-discord-composer-muted);
	--mana-chat-input-icon-hover: var(--staryl-discord-composer-text);
	--mana-chat-input-border: var(--staryl-discord-server);

	/* Neutralize DaisyUI / Nuxt UI theme surfaces inside the mock. */
	--color-base-100: var(--staryl-discord-chrome);
	--color-base-200: var(--staryl-discord-sidebar);
	--color-base-300: var(--staryl-discord-chrome);
	--color-base-content: var(--staryl-discord-primary-text);
	--discord-surface: var(--staryl-discord-chrome);

	@apply relative flex flex-col overflow-hidden;
	background-color: var(--staryl-discord-chrome);
	color: var(--staryl-discord-primary-text);
}

.staryl-discord-workspace {
	@apply flex min-h-0;
	height: 32rem;
}

.staryl-discord-main {
	@apply relative flex min-h-0 min-w-0 flex-1 flex-col;
	background-color: var(--staryl-discord-chrome);
}

.staryl-discord-main > :deep(.discord-chat) {
	@apply min-h-0 flex-1;
	padding-bottom: 2.75rem;
}

.staryl-discord-main-picker-open > :deep(.discord-chat) {
	padding-bottom: 0;
}

.staryl-discord-shell :deep(.discord-channel-header) {
	background-color: var(--staryl-discord-chrome);
	border-color: var(--staryl-discord-server);
	box-shadow: 0 1px 0 var(--staryl-discord-header-edge);
}

.staryl-discord-shell :deep(.discord-chat) {
	background-color: var(--staryl-discord-chrome);
}

.staryl-discord-shell :deep(.discord-chat-messages .discord-message:hover) {
	background-color: var(--staryl-discord-message-hover);
}

.staryl-command-picker {
	@apply absolute inset-x-0 bottom-0 z-2;
	background-color: transparent;
}

.staryl-composer-slash-field {
	@apply relative flex h-full min-w-0 flex-1 items-center;
	flex-basis: 0;
}

.staryl-composer-slash-field .discord-message-composer-input {
	@apply h-full min-w-0 flex-1 border-0 bg-transparent py-0 pr-2 pl-1 text-base leading-none outline-none;
	appearance: none;
	flex-basis: 0;
	width: 100%;
	color: var(--staryl-discord-composer-text);
}

.staryl-composer-slash-field .discord-message-composer-input:focus,
.staryl-composer-slash-field .discord-message-composer-input:focus-visible {
	outline: none;
	box-shadow: none;
}

.staryl-composer-slash-field .discord-message-composer-input::placeholder {
	color: var(--staryl-discord-composer-muted);
	opacity: 1;
}

/* The chip is inline text with real spaces: a flex box would drop them. */
.staryl-composer-slash-composed {
	@apply pointer-events-none absolute top-1/2 left-1 z-0 -translate-y-1/2;
}

.staryl-composer-slash-mirror {
	position: relative;
	z-index: 1;
	color: transparent;
	caret-color: var(--staryl-discord-composer-text);
}

.staryl-command-response {
	@apply m-0 text-base;
	color: var(--staryl-discord-primary-text);
}

/* `## Staryl setup`: Discord draws a level-two heading 20px bold. */
.staryl-setup-heading {
	@apply m-0 text-xl leading-6 font-bold;
	color: var(--staryl-discord-primary-text);
}

@media (max-width: 767.98px) {
	.staryl-discord-workspace {
		height: 28rem;
	}

	/* Mana's floating composer: a 48px pill, 16px off the bottom edge. */
	.staryl-discord-main > :deep(.discord-chat) {
		padding-bottom: 4.5rem;
	}

	/* The composer floats over the messages, with its scrim behind it. */
	.staryl-command-picker {
		@apply z-3;
	}

	/* Solid behind the flush picker and composer (no channel peek gap). */
	.staryl-command-picker-picking {
		background-color: var(--staryl-discord-chrome);
	}

	.staryl-command-picker :deep(.discord-slash-command-suggestions) {
		@apply mx-0 mb-0;
		border: none;
	}
}
</style>

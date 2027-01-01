import type {
	VerificationChange,
	VerificationStagesRecord,
	VerificationStageStore,
} from "#server/utils/verification/store";
import type { VerificationMessageState } from "#shared/utils/verification-stages";
import type { API } from "@discordjs/core/http-only";
import { DiscordAPIError } from "@discordjs/rest";
import {
	type APIMessage,
	type Snowflake,
	ButtonStyle,
	ComponentType,
	MessageFlags,
	RESTJSONErrorCodes,
	type RESTPostAPIChannelMessageJSONBody,
} from "discord-api-types/v10";

/**
 * The name of the bot's handler for the members' side of the verification: the
 * button of the verification message and the challenges. It is the first part
 * of every custom ID the bot reads, `verificationMember.<guild>.start` here.
 * The bot's `verification/ids.ts` owns the format; this is its port.
 */
const MEMBER_HANDLER = "verificationMember";

/** The accent of the message, the bot's `Colors.Green` (`0x4caf50`). Written in decimal: the linter and the formatter disagree on the case of hex digits. */
const MESSAGE_ACCENT = 5_025_616;

/**
 * The copy of the message. The bot writes it in the language of the server;
 * the site has no translator on its server side, so the message it posts is
 * English, and the bot's panel in Discord puts it back in the server's
 * language when it edits the message.
 */
const MESSAGE_COPY = {
	button: "Verify",
	description:
		"Press the button below to pass the stages of this server. My answers are private.",
	title: "Verification",
} as const;

/** The custom ID of the button that starts a member's stages in a guild. */
export function verificationStartId(guildId: Snowflake): string {
	return `${MEMBER_HANDLER}.${guildId}.start`;
}

/**
 * The verification message: a title, a sentence, and the button members press
 * to start a stage. It is the bot's `renderVerificationMessage()`: the bot
 * answers the button by the custom ID, so the two must stay the same.
 */
export function renderVerificationMessage(guildId: Snowflake): RESTPostAPIChannelMessageJSONBody {
	return {
		allowed_mentions: { parse: [] },
		components: [
			{
				accent_color: MESSAGE_ACCENT,
				components: [
					{
						content: `## ${MESSAGE_COPY.title}\n${MESSAGE_COPY.description}`,
						type: ComponentType.TextDisplay,
					},
				],
				type: ComponentType.Container,
			},
			{
				components: [
					{
						custom_id: verificationStartId(guildId),
						label: MESSAGE_COPY.button,
						style: ButtonStyle.Success,
						type: ComponentType.Button,
					},
				],
				type: ComponentType.ActionRow,
			},
		],
		flags: MessageFlags.IsComponentsV2,
	};
}

/** What Discord answers for a message or channel that is gone, or that WolfStar can no longer see. */
const GONE_CODES: ReadonlySet<number> = new Set([
	RESTJSONErrorCodes.UnknownMessage,
	RESTJSONErrorCodes.UnknownChannel,
	RESTJSONErrorCodes.MissingAccess,
]);

function isDiscordCode(error: unknown, code: RESTJSONErrorCodes): boolean {
	return error instanceof DiscordAPIError && Number(error.code) === Number(code);
}

/** Runs a call to Discord, and answers `null` when what it asked for is gone. */
async function orGone<Value>(call: Promise<Value>): Promise<Value | null> {
	try {
		return await call;
	} catch (error) {
		if (error instanceof DiscordAPIError && GONE_CODES.has(Number(error.code))) return null;
		throw error;
	}
}

/**
 * What the verification message of a guild is now, read from Discord: one that
 * was deleted, or is in a channel the bot no longer sees, is no message, and
 * the one the Join Guard posted has a link where the button should be. Posting
 * does not need Read Message History and reading does: a message the bot may
 * not read is taken to be right.
 */
export async function readVerificationMessageState(
	api: Pick<API, "channels">,
	record: Pick<VerificationStagesRecord, "messageChannelId" | "messageId">,
): Promise<VerificationMessageState> {
	const { messageChannelId, messageId } = record;
	if (messageChannelId === null || messageId === null) return "None";

	let message: APIMessage | null;
	try {
		message = await orGone(api.channels.getMessage(messageChannelId, messageId));
	} catch (error) {
		if (isDiscordCode(error, RESTJSONErrorCodes.MissingPermissions)) return "Button";
		throw error;
	}
	if (message === null) return "None";

	const hasButton = (message.components ?? []).some(
		(row) =>
			row.type === ComponentType.ActionRow &&
			row.components.some(
				(component) =>
					component.type === ComponentType.Button && component.style !== ButtonStyle.Link,
			),
	);
	return hasButton ? "Button" : "Link";
}

/** What posting the message did. */
interface PostedVerificationMessage {
	/** `true` when the message stood in this channel already and was updated in place. */
	edited: boolean;
	/** The message that stands now. */
	messageId: Snowflake;
	/** Where the message was before, `null` when there was none or it was updated in place. */
	previousChannelId: Snowflake | null;
	/** The message that stood before, `null` when there was none or it was updated in place. */
	previousMessageId: Snowflake | null;
}

type PostChange = VerificationChange<PostedVerificationMessage, { code: "conflict" }>;

/**
 * Posts the verification message in a channel, or moves it there. It follows
 * the bot's panel: the new message is posted first, the write that remembers
 * it runs against the revision the page read, and only then is the old message
 * deleted. A write that is refused deletes the new message instead, so a
 * conflict leaves one message, not two.
 *
 * A message that stands in the channel already is updated in place, which
 * writes nothing: its ID does not change.
 */
export async function postVerificationMessage(input: {
	api: Pick<API, "channels">;
	channelId: Snowflake;
	guildId: Snowflake;
	revision: number;
	store: VerificationStageStore;
}): Promise<PostChange> {
	const { api, channelId, guildId, revision, store } = input;
	const message = renderVerificationMessage(guildId);

	const before = await store.read(guildId);
	if (before.revision !== revision) return { error: { code: "conflict" }, ok: false };

	if (before.messageChannelId === channelId && before.messageId !== null) {
		const standing = await orGone(
			api.channels.editMessage(channelId, before.messageId, message),
		);
		if (standing !== null) {
			return {
				ok: true,
				value: {
					edited: true,
					messageId: before.messageId,
					previousChannelId: null,
					previousMessageId: null,
				},
			};
		}
	}

	const posted = await api.channels.createMessage(channelId, message);
	let remembered: PostChange;
	try {
		remembered = await store.change(guildId, revision, async (writes, current) => {
			await writes.setMessage(channelId, posted.id);
			return {
				ok: true,
				value: {
					edited: false,
					messageId: posted.id,
					previousChannelId: current.messageChannelId,
					previousMessageId: current.messageId,
				},
			};
		});
	} catch (error) {
		// A cleanup that fails must not hide why the write failed.
		await orGone(api.channels.deleteMessage(channelId, posted.id)).catch(() => null);
		throw error;
	}

	// A cleanup that fails must not hide the conflict, nor the write that went through:
	// the worst it leaves is a message that nothing points to.
	if (!remembered.ok) {
		await orGone(api.channels.deleteMessage(channelId, posted.id)).catch(() => null);
		return remembered;
	}

	// The old message goes last. One the bot cannot reach any more is nothing to delete.
	const { previousChannelId, previousMessageId } = remembered.value;
	if (previousChannelId !== null && previousMessageId !== null) {
		await orGone(api.channels.deleteMessage(previousChannelId, previousMessageId)).catch(
			() => null,
		);
	}
	return remembered;
}

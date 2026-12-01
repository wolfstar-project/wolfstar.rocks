import {
	onboardingStartId,
	postOnboardingMessage,
	renderOnboardingMessage,
} from "#server/utils/onboarding/message";
import { DiscordAPIError } from "@discordjs/rest";
import { RESTJSONErrorCodes } from "discord-api-types/v10";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryOnboardingStore } from "./memory-store";

const GUILD = "100000000000000009";
const VERIFY = "400000000000000002";
const RULES = "400000000000000003";
const OLD_MESSAGE = "500000000000000001";
const NEW_MESSAGE = "500000000000000002";

const channels = {
	createMessage: vi.fn(),
	deleteMessage: vi.fn(),
	editMessage: vi.fn(),
	getMessage: vi.fn(),
};

function discordError(code: number) {
	return new DiscordAPIError({ code, message: "gone" }, code, 404, "GET", "", {});
}

function post(
	memory: ReturnType<typeof createMemoryOnboardingStore>,
	channelId: string,
	revision: number,
) {
	return postOnboardingMessage({
		api: { channels } as never,
		channelId,
		guildId: GUILD,
		revision,
		store: memory.store,
	});
}

beforeEach(() => {
	vi.clearAllMocks();
	channels.createMessage.mockResolvedValue({ id: NEW_MESSAGE });
	channels.getMessage.mockResolvedValue({ id: OLD_MESSAGE });
});

describe("the verification message", () => {
	it("has the button the bot answers, by the bot's custom ID", () => {
		const message = renderOnboardingMessage(GUILD);
		const row = (message.components ?? [])[1] as { components: { custom_id: string }[] };
		const [button] = row.components;

		expect(onboardingStartId(GUILD)).toBe(`onboardingVerify.${GUILD}.start`);
		expect(button?.custom_id).toBe(onboardingStartId(GUILD));
		expect(message.flags).toBe(1 << 15);
		expect(message.allowed_mentions).toStrictEqual({ parse: [] });
	});
});

describe("postOnboardingMessage()", () => {
	it("posts the first message and remembers it", async () => {
		const memory = createMemoryOnboardingStore({ revision: 2 });

		const result = await post(memory, VERIFY, 2);

		expect(result).toStrictEqual({
			ok: true,
			value: {
				edited: false,
				messageId: NEW_MESSAGE,
				previousChannelId: null,
				previousMessageId: null,
			},
		});
		expect(channels.createMessage).toHaveBeenCalledWith(VERIFY, renderOnboardingMessage(GUILD));
		expect(channels.deleteMessage).not.toHaveBeenCalled();
		expect(memory.record()).toMatchObject({
			messageChannelId: VERIFY,
			messageId: NEW_MESSAGE,
			revision: 3,
		});
	});

	it("moves the message: posts it, remembers it, then deletes the old one", async () => {
		const memory = createMemoryOnboardingStore({
			messageChannelId: VERIFY,
			messageId: OLD_MESSAGE,
		});

		const result = await post(memory, RULES, 0);

		expect(result).toStrictEqual({
			ok: true,
			value: {
				edited: false,
				messageId: NEW_MESSAGE,
				previousChannelId: VERIFY,
				previousMessageId: OLD_MESSAGE,
			},
		});
		expect(channels.deleteMessage).toHaveBeenCalledExactlyOnceWith(VERIFY, OLD_MESSAGE);
		expect(memory.record()).toMatchObject({ messageChannelId: RULES, messageId: NEW_MESSAGE });
	});

	it("updates the message in place when it stands in the channel, writing nothing", async () => {
		const memory = createMemoryOnboardingStore({
			messageChannelId: VERIFY,
			messageId: OLD_MESSAGE,
			revision: 4,
		});

		const result = await post(memory, VERIFY, 4);

		expect(result).toStrictEqual({
			ok: true,
			value: {
				edited: true,
				messageId: OLD_MESSAGE,
				previousChannelId: null,
				previousMessageId: null,
			},
		});
		expect(channels.editMessage).toHaveBeenCalledWith(
			VERIFY,
			OLD_MESSAGE,
			renderOnboardingMessage(GUILD),
		);
		expect(channels.createMessage).not.toHaveBeenCalled();
		expect(memory.record()).toMatchObject({ messageId: OLD_MESSAGE, revision: 4 });
	});

	it("posts a new message when the one in the channel was deleted", async () => {
		channels.getMessage.mockRejectedValue(discordError(RESTJSONErrorCodes.UnknownMessage));
		const memory = createMemoryOnboardingStore({
			messageChannelId: VERIFY,
			messageId: OLD_MESSAGE,
		});

		const result = await post(memory, VERIFY, 0);

		expect(result.ok).toBe(true);
		expect(channels.createMessage).toHaveBeenCalledOnce();
		expect(channels.editMessage).not.toHaveBeenCalled();
		expect(memory.record().messageId).toBe(NEW_MESSAGE);
	});

	it("does not post when the page read an older revision", async () => {
		const memory = createMemoryOnboardingStore({ revision: 5 });

		const result = await post(memory, VERIFY, 4);

		expect(result).toStrictEqual({ error: { code: "conflict" }, ok: false });
		expect(channels.createMessage).not.toHaveBeenCalled();
	});

	it("deletes the new message when the onboarding changed while it was posted", async () => {
		const memory = createMemoryOnboardingStore({ messageId: null, revision: 1 });
		// Another administrator writes between the read and the guarded write.
		channels.createMessage.mockImplementation(async () => {
			await memory.store.change(GUILD, 1, async (writes) => {
				await writes.setLogChannel("400000000000000001");
				return { ok: true, value: undefined };
			});
			return { id: NEW_MESSAGE };
		});

		const result = await post(memory, VERIFY, 1);

		expect(result).toStrictEqual({ error: { code: "conflict" }, ok: false });
		expect(channels.deleteMessage).toHaveBeenCalledExactlyOnceWith(VERIFY, NEW_MESSAGE);
		expect(memory.record().messageId).toBeNull();
	});

	it("keeps the move when the old message is already gone", async () => {
		channels.deleteMessage.mockRejectedValue(discordError(RESTJSONErrorCodes.UnknownMessage));
		const memory = createMemoryOnboardingStore({
			messageChannelId: VERIFY,
			messageId: OLD_MESSAGE,
		});

		const result = await post(memory, RULES, 0);

		expect(result.ok).toBe(true);
		expect(memory.record().messageChannelId).toBe(RULES);
	});

	it("keeps the move when the old message cannot be deleted", async () => {
		channels.deleteMessage.mockRejectedValue(new Error("Discord is busy"));
		const memory = createMemoryOnboardingStore({
			messageChannelId: VERIFY,
			messageId: OLD_MESSAGE,
		});

		const result = await post(memory, RULES, 0);

		expect(result.ok).toBe(true);
		expect(memory.record()).toMatchObject({ messageChannelId: RULES, messageId: NEW_MESSAGE });
	});

	it("answers the conflict when the new message cannot be deleted either", async () => {
		const memory = createMemoryOnboardingStore({ messageId: null, revision: 1 });
		channels.createMessage.mockImplementation(async () => {
			await memory.store.change(GUILD, 1, async (writes) => {
				await writes.setLogChannel("400000000000000001");
				return { ok: true, value: undefined };
			});
			return { id: NEW_MESSAGE };
		});
		channels.deleteMessage.mockRejectedValue(new Error("Discord is busy"));

		const result = await post(memory, VERIFY, 1);

		expect(result).toStrictEqual({ error: { code: "conflict" }, ok: false });
	});

	it("lets a failed post through, and writes nothing", async () => {
		channels.createMessage.mockRejectedValue(new Error("Discord is down"));
		const memory = createMemoryOnboardingStore();

		await expect(post(memory, VERIFY, 0)).rejects.toThrow("Discord is down");
		expect(memory.record()).toMatchObject({ messageId: null, revision: 0 });
	});

	it("reports the failed write, not the failed cleanup", async () => {
		const memory = createMemoryOnboardingStore();
		const store = {
			...memory.store,
			change: () => Promise.reject(new Error("The database is down")),
		};
		channels.deleteMessage.mockRejectedValue(new Error("Discord is busy"));

		await expect(
			postOnboardingMessage({
				api: { channels } as never,
				channelId: VERIFY,
				guildId: GUILD,
				revision: 0,
				store,
			}),
		).rejects.toThrow("The database is down");
	});
});

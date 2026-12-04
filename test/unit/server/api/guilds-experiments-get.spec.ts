import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockEligibleSettings, authorizeMessages } = vi.hoisted(() => {
	const globals = globalThis as Record<string, unknown>;
	globals.defineWrappedResponseHandler = (fn: unknown, options: unknown) =>
		Object.assign(fn as object, { options });
	globals.seconds = (n: number) => n;
	return { mockEligibleSettings: vi.fn(), authorizeMessages: [] as string[] };
});

vi.mock("#server/utils/experiments", () => ({ eligibleSettings: mockEligibleSettings }));
vi.mock("#server/utils/guilds/manager", () => ({
	authorizeGuildManager: (message: string) => {
		authorizeMessages.push(message);
		return vi.fn();
	},
	useManagedGuild: () => ({ guild: { id: "guild-1" }, member: { user: { id: "user-1" } } }),
}));

import type { H3Event } from "h3";
import getHandler from "#server/api/guilds/[guild]/experiments.get";

const callHandler = getHandler as unknown as (event: H3Event) => Promise<unknown>;

describe("GET /api/guilds/:guild/experiments", () => {
	beforeEach(() => {
		mockEligibleSettings.mockReset();
	});

	it("lists the gated settings Ring has on for the guild", async () => {
		mockEligibleSettings.mockResolvedValue(["logsComponentsLayout"]);

		await expect(callHandler({} as H3Event)).resolves.toStrictEqual({
			settings: ["logsComponentsLayout"],
		});
		expect(mockEligibleSettings).toHaveBeenCalledWith("guild-1");
	});

	it("lists nothing when Ring has none on", async () => {
		mockEligibleSettings.mockResolvedValue([]);

		await expect(callHandler({} as H3Event)).resolves.toStrictEqual({ settings: [] });
	});

	it("is for the managers of the guild, and logs a failure", () => {
		const { options } = getHandler as unknown as {
			options: {
				auth: boolean;
				onError: (log: { error: (e: unknown) => void }, e: unknown) => void;
			};
		};
		const log = { error: vi.fn() };
		const error = new Error("boom");

		options.onError(log, error);

		expect(options.auth).toBe(true);
		expect(authorizeMessages).toContainEqual(expect.stringContaining("experiments"));
		expect(log.error).toHaveBeenCalledWith(error);
	});
});

// Mock the explicit server imports at the same boundaries as the former globals.
vi.mock("#server/utils/wrappedEventHandler", () => ({
	defineWrappedResponseHandler: (...args: unknown[]) =>
		(
			Reflect.get(globalThis, "defineWrappedResponseHandler") as (
				...args: unknown[]
			) => unknown
		)(...args),
}));

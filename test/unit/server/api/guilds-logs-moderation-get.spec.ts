import type { H3Event } from "h3";
import { beforeEach, describe, expect, it, vi } from "vitest";

// A stand-in for the ORM's filter expressions: each column method returns a
// plain description of itself, so a test can read back what the route asked for.
type Expression =
	| { column: string; op: string; value?: unknown }
	| { op: "and" | "or"; args: Expression[] };

const columnProxy = new Proxy(
	{},
	{
		get: (_target, column: string) =>
			new Proxy(
				{},
				{
					get:
						(_inner, op: string) =>
						(value?: unknown): Expression => ({ column, op, value }),
				},
			),
	},
);

const { state, mockGetGuild, mockResolveGuildMembers, mockCanManage, mockGetCurrentMember } =
	vi.hoisted(() => {
		const state = {
			actionWheres: [] as Expression[][],
			caseDataWheres: [] as Expression[],
			rows: [] as Record<string, unknown>[],
			caseData: [] as Record<string, unknown>[],
			query: {} as Record<string, unknown>,
		};
		const mockGetGuild = vi.fn();
		const mockResolveGuildMembers = vi.fn();
		const mockCanManage = vi.fn();
		const mockGetCurrentMember = vi.fn();

		const globals = globalThis as Record<string, unknown>;
		globals["defineWrappedCachedResponseHandler"] = (fn: unknown, options: unknown) =>
			Object.assign(fn as object, { options });
		globals["getGuildParam"] = () => "123456789012345678";
		globals["getGuild"] = mockGetGuild;
		globals["getCurrentMember"] = mockGetCurrentMember;
		globals["canManage"] = mockCanManage;
		globals["getRequestURL"] = () => new URL("http://localhost/?status=open");
		globals["getValidatedQuery"] = (_event: unknown, validate: (body: unknown) => unknown) =>
			Promise.resolve(validate(state.query));
		globals["timestampStringToUtcIso"] = (value: string) => `${value.replace(" ", "T")}Z`;
		globals["asTimestampString"] = (value: string) => value;
		globals["containsPattern"] = (value: string) => `%${value}%`;
		globals["seconds"] = (value: number) => value * 1000;

		return {
			state,
			mockGetGuild,
			mockResolveGuildMembers,
			mockCanManage,
			mockGetCurrentMember,
		};
	});

vi.mock("#server/database/prisma", () => {
	// Each `where` returns a new collection carrying every filter so far, as the ORM does.
	function actionCollection(filters: Expression[]): unknown {
		return {
			where: (build: (row: unknown) => Expression) =>
				actionCollection([...filters, build(columnProxy)]),
			orderBy: () => ({
				limit: () => ({
					offset: () => ({
						all: () => {
							state.actionWheres.push(filters);
							return Promise.resolve(state.rows);
						},
					}),
				}),
			}),
			aggregate: () => Promise.resolve({ total: state.rows.length }),
		};
	}

	return {
		db: {
			orm: {
				public: {
					ModerationAction: actionCollection([]),
					ModerationCaseData: {
						where: (build: (row: unknown) => Expression) => {
							state.caseDataWheres.push(build(columnProxy));
							return { all: () => Promise.resolve(state.caseData) };
						},
					},
				},
			},
		},
	};
});

vi.mock("@prisma/orm-postgres/orm-client", () => ({
	and: (...args: Expression[]) => ({ op: "and", args }),
	or: (...args: Expression[]) => ({ op: "or", args }),
}));

vi.mock("#server/utils/audit/resolve-members", () => ({
	fallbackMember: (id: string) => ({ user: { id, username: id } }),
	resolveGuildMembers: mockResolveGuildMembers,
}));

vi.mock("evlog", () => ({
	useLogger: vi.fn().mockReturnValue({ set: vi.fn(), error: vi.fn() }),
	createError: vi.fn((opts: Record<string, unknown>) =>
		Object.assign(new Error(String(opts["message"])), opts),
	),
}));

import handler from "#server/api/guilds/[guild]/logs/moderation.get";
import { MODERATION_TYPE_ENCODED_MARKER } from "#shared/types/moderation-types";

type Handler = ((
	event: H3Event,
) => Promise<{ entries: Record<string, unknown>[]; total: number }>) & {
	options: { authorize: (event: H3Event) => Promise<void> };
};
const callHandler = handler as unknown as Handler;
const event = {} as H3Event;

// The bot's encoding: a marker, the type in the second byte, the flags in the first.
const MUTE = 2;
const ARCHIVED = 1 << 3;
const COMPLETED = 1 << 4;
const muteMetadata = (flags: number) => MODERATION_TYPE_ENCODED_MARKER | (MUTE << 8) | flags;

function moderationRow(overrides: Record<string, unknown> = {}) {
	return {
		id: 7,
		hash: "a1b2c3d4",
		guildId: 123456789012345678n,
		action: "AddRole",
		metadata: muteMetadata(COMPLETED),
		createdAt: "2026-05-15 00:00:00.000",
		duration: 3600,
		targetId: 111111111111111111n,
		moderatorId: 222222222222222222n,
		reason: "Spam",
		referenceId: null,
		...overrides,
	};
}

function lastActionFilters(): Expression[] {
	return state.actionWheres.at(-1) ?? [];
}

describe("GET /api/guilds/:guild/logs/moderation", () => {
	beforeEach(() => {
		state.actionWheres = [];
		state.caseDataWheres = [];
		state.rows = [moderationRow()];
		state.caseData = [];
		state.query = {};
		mockGetGuild.mockResolvedValue({ id: "123456789012345678" });
		mockResolveGuildMembers.mockResolvedValue(new Map());
		mockGetCurrentMember.mockResolvedValue({ user: { id: "333333333333333333" } });
		mockCanManage.mockResolvedValue(undefined);
	});

	it("filters by nothing but the server when no filter is set", async () => {
		await callHandler(event);

		expect(lastActionFilters()).toStrictEqual([
			{ column: "guildId", op: "eq", value: 123456789012345678n },
		]);
	});

	it("selects the archived cases of every type, encoded or not", async () => {
		state.query = { status: "archived" };
		await callHandler(event);

		const statusFilter = lastActionFilters()[1];
		expect(statusFilter).toMatchObject({ op: "or" });
		if (statusFilter?.op !== "or") throw new Error("expected an `or` filter");

		const [encoded, ...legacy] = statusFilter.args;
		expect(encoded).toMatchObject({ column: "metadata", op: "in" });
		const encodedValues = (encoded as { value: number[] }).value;
		expect(encodedValues).toContain(muteMetadata(ARCHIVED));
		expect(encodedValues).not.toContain(muteMetadata(COMPLETED));

		// Unmarked rows: each action with the flags that leave the case archived.
		expect(legacy).toHaveLength(11);
		const ban = legacy.find((filter) =>
			(filter as { args: Expression[] }).args.some(
				(arg) =>
					(arg as { column?: string; value?: unknown }).column === "action" &&
					(arg as { value: string[] }).value[0] === "Ban",
			),
		);
		expect(ban).toMatchObject({ op: "and" });
		const banArgs = (ban as { args: Expression[] }).args;
		expect(banArgs[0]).toMatchObject({ column: "metadata", op: "in" });
		expect((banArgs[0] as { value: number[] }).value).toContain(ARCHIVED);
	});

	it("combines the type and the state in one filter", async () => {
		state.query = { status: "open", typeCode: "1" };
		await callHandler(event);

		const filter = lastActionFilters()[1];
		if (filter?.op !== "or") throw new Error("expected an `or` filter");
		// A removed warning is an undo, so only an unmarked `AddWarning` row can be open.
		expect(filter.args).toHaveLength(2);
		const legacyArgs = (filter.args[1] as { args: Expression[] }).args;
		expect(legacyArgs[1]).toStrictEqual({
			column: "action",
			op: "in",
			value: ["AddWarning"],
		});
	});

	it("searches the reason only for a plain word", async () => {
		state.query = { q: "spam" };
		await callHandler(event);

		expect(lastActionFilters()[1]).toStrictEqual({
			column: "reason",
			op: "ilike",
			value: "%spam%",
		});
	});

	it("also finds the member or the moderator when the search is a Discord ID", async () => {
		state.query = { q: "111111111111111111" };
		await callHandler(event);

		expect(lastActionFilters()[1]).toStrictEqual({
			op: "or",
			args: [
				{ column: "reason", op: "ilike", value: "%111111111111111111%" },
				{ column: "targetId", op: "eq", value: 111111111111111111n },
				{ column: "moderatorId", op: "eq", value: 111111111111111111n },
			],
		});
	});

	it("also finds the case itself when the search is a short number", async () => {
		state.query = { q: "42" };
		await callHandler(event);

		expect(lastActionFilters()[1]).toStrictEqual({
			op: "or",
			args: [
				{ column: "reason", op: "ilike", value: "%42%" },
				{ column: "id", op: "eq", value: 42 },
			],
		});
	});

	it("also finds the case by its ID, in any letter case", async () => {
		state.query = { q: "A1B2C3D4" };
		await callHandler(event);

		expect(lastActionFilters()[1]).toStrictEqual({
			op: "or",
			args: [
				{ column: "reason", op: "ilike", value: "%A1B2C3D4%" },
				{ column: "hash", op: "eq", value: "a1b2c3d4" },
			],
		});
	});

	it("does not read a word that only looks like an ID as one", async () => {
		state.query = { q: "g1b2c3d4" };
		await callHandler(event);

		expect(lastActionFilters()[1]).toStrictEqual({
			column: "reason",
			op: "ilike",
			value: "%g1b2c3d4%",
		});
	});

	it("finds a case by a ten-digit number up to the largest one, and no further", async () => {
		state.query = { q: "2147483647" };
		await callHandler(event);
		expect(lastActionFilters()[1]).toStrictEqual({
			op: "or",
			args: [
				{ column: "reason", op: "ilike", value: "%2147483647%" },
				{ column: "id", op: "eq", value: 2147483647 },
			],
		});

		state.query = { q: "2147483648" };
		await callHandler(event);
		expect(lastActionFilters()[1]).toStrictEqual({
			column: "reason",
			op: "ilike",
			value: "%2147483648%",
		});
	});

	it("refuses a state the bot does not know", async () => {
		state.query = { status: "pending" };
		await expect(callHandler(event)).rejects.toThrow(/"open" \| "completed" \| "archived"/u);
	});

	it("answers each case with its state, the roles it holds and the message it is about", async () => {
		state.caseData = [
			{
				caseId: 7,
				guildId: 123456789012345678n,
				extraData: ["444444444444444444"],
				channelId: 555555555555555555n,
				messageId: 666666666666666666n,
			},
		];
		const { entries } = await callHandler(event);

		expect(state.caseDataWheres[0]).toStrictEqual({
			op: "and",
			args: [
				{ column: "guildId", op: "eq", value: 123456789012345678n },
				{ column: "caseId", op: "in", value: [7] },
			],
		});
		expect(entries[0]).toMatchObject({
			id: "a1b2c3d4",
			caseNumber: 7,
			typeName: "Mute",
			status: "completed",
			extra: { kind: "roles", roleIds: ["444444444444444444"] },
			message: { channelId: "555555555555555555", messageId: "666666666666666666" },
			userId: "111111111111111111",
		});
		// Snowflakes cross the API as strings: a `bigint` would make the answer unserializable.
		expect(() => JSON.stringify(entries)).not.toThrow();
	});

	it("answers a case without stored data with neither extra data nor message", async () => {
		const { entries } = await callHandler(event);

		expect(entries[0]).toMatchObject({ extra: null, message: null });
	});

	it("does not look for case data when the page is empty", async () => {
		state.rows = [];
		await callHandler(event);

		expect(state.caseDataWheres).toHaveLength(0);
	});

	it("checks the manage permission in `authorize`, so a cached answer is guarded too", async () => {
		mockCanManage.mockRejectedValueOnce(Object.assign(new Error("Forbidden"), { status: 403 }));

		await expect(callHandler.options.authorize(event)).rejects.toMatchObject({ status: 403 });
		expect(mockCanManage).toHaveBeenCalledOnce();
	});
});

// Mock the explicit server imports at the same boundaries as the former globals.
vi.mock("#server/utils/wrappedEventHandler", () => ({
	defineWrappedCachedResponseHandler: (...args: unknown[]) =>
		(
			Reflect.get(globalThis, "defineWrappedCachedResponseHandler") as (
				...args: unknown[]
			) => unknown
		)(...args),
}));
vi.mock("#server/utils/shared", () => ({
	getGuildParam: (...args: unknown[]) =>
		(Reflect.get(globalThis, "getGuildParam") as (...args: unknown[]) => unknown)(...args),
}));
vi.mock("#server/utils/discord/index", () => ({
	getGuild: (...args: unknown[]) =>
		(Reflect.get(globalThis, "getGuild") as (...args: unknown[]) => unknown)(...args),
	getCurrentMember: (...args: unknown[]) =>
		(Reflect.get(globalThis, "getCurrentMember") as (...args: unknown[]) => unknown)(...args),
	canManage: (...args: unknown[]) =>
		(Reflect.get(globalThis, "canManage") as (...args: unknown[]) => unknown)(...args),
}));
vi.mock("nuxt/server", async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	getRequestURL: (...args: unknown[]) =>
		(Reflect.get(globalThis, "getRequestURL") as (...args: unknown[]) => unknown)(...args),
	getValidatedQuery: (...args: unknown[]) =>
		(Reflect.get(globalThis, "getValidatedQuery") as (...args: unknown[]) => unknown)(...args),
}));
vi.mock("#server/utils/timestamp-string", () => ({
	timestampStringToUtcIso: (...args: unknown[]) =>
		(Reflect.get(globalThis, "timestampStringToUtcIso") as (...args: unknown[]) => unknown)(
			...args,
		),
	asTimestampString: (...args: unknown[]) =>
		(Reflect.get(globalThis, "asTimestampString") as (...args: unknown[]) => unknown)(...args),
}));
vi.mock("#server/utils/like-pattern", () => ({
	containsPattern: (...args: unknown[]) =>
		(Reflect.get(globalThis, "containsPattern") as (...args: unknown[]) => unknown)(...args),
}));

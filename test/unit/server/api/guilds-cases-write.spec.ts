import type { H3Event } from "h3";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { state, mocks } = vi.hoisted(() => {
	// `seconds` is an auto import of the routes, so it is read from the globals.
	Object.assign(globalThis, { seconds: (value: number) => value * 1000 });
	return {
		state: { caseParam: "7", body: undefined as unknown },
		mocks: {
			audit: vi.fn(),
			findCaseRow: vi.fn(),
			botApiFetch: vi.fn(),
			guildManager: vi.fn(),
			isCaseModerator: vi.fn(),
		},
	};
});

const guild = { id: "123456789012345678", owner_id: "1" };
const member = { user: { id: "333333333333333333", username: "mod" }, roles: [] };

vi.mock("#server/utils/wrappedEventHandler", () => ({
	defineWrappedResponseHandler: (fn: unknown, options: unknown) =>
		Object.assign(fn as object, { options }),
}));
vi.mock("#server/utils/bot-api/session", () => ({ botApiFetch: mocks.botApiFetch }));
vi.mock("#server/utils/guilds/manager", () => ({
	authorizeGuildManager: () => mocks.guildManager,
	useManagedGuild: () => ({ guild, member }),
}));
vi.mock("#server/database/settings/functions", () => ({
	readSettings: vi.fn().mockResolvedValue({ rolesModerator: [], rolesAdmin: [] }),
}));
vi.mock("#server/utils/discord/admin", () => ({ memberPermissions: () => 0n }));
vi.mock("#server/utils/moderation/access", () => ({ isCaseModerator: mocks.isCaseModerator }));
vi.mock("#server/utils/moderation/case-detail", () => ({ findCaseRow: mocks.findCaseRow }));
vi.mock("nuxt/server", () => ({
	createError: (opts: Record<string, unknown>) =>
		Object.assign(new Error(String(opts["message"])), {
			status: opts["statusCode"],
			data: opts["data"],
			cause: opts["cause"],
		}),
	getRouterParam: () => state.caseParam,
	readBody: () =>
		state.body instanceof Error ? Promise.reject(state.body) : Promise.resolve(state.body),
}));
vi.mock("evlog", async (importOriginal) => ({
	...(await importOriginal<typeof import("evlog")>()),
	createError: (opts: Record<string, unknown>) =>
		Object.assign(new Error(String(opts["message"])), opts),
	useLogger: () => ({ set: vi.fn(), error: vi.fn() }),
	withAuditMethods: () => ({ audit: mocks.audit }),
}));
vi.mock("nitro", () => ({ defineRouteMeta: vi.fn() }));

import remove from "#server/api/guilds/[guild]/cases/[case].delete";
import patch from "#server/api/guilds/[guild]/cases/[case].patch";
import archive from "#server/api/guilds/[guild]/cases/[case]/archive.post";

type Handler = ((event: H3Event) => Promise<unknown>) & {
	options: { authorize: (event: H3Event) => Promise<void>; rateLimit: { limit: number } };
};
const edit = patch as unknown as Handler;
const archiveCase = archive as unknown as Handler;
const deleteCase = remove as unknown as Handler;
/** A request with the headers a body leaves; `length` 0 is a request with none. */
function requestWith(length: number): H3Event {
	return {
		req: { headers: new Headers({ "content-length": String(length) }) },
		res: { status: 200, headers: new Headers() },
	} as unknown as H3Event;
}
const event = requestWith(20);

const outcome = {
	changes: [{ field: "reason", before: "Spam", after: "Spam in #general" }],
	warnings: [],
};

/** What `$fetch` throws when the bot answers with a status. */
function botRefusal(status: number, data?: unknown) {
	return Object.assign(new Error(`bot ${status}`), { status, data });
}

beforeEach(() => {
	state.caseParam = "7";
	state.body = undefined;
	for (const mock of Object.values(mocks)) mock.mockReset();
	mocks.botApiFetch.mockResolvedValue(outcome);
	mocks.isCaseModerator.mockReturnValue(true);
	mocks.guildManager.mockResolvedValue(undefined);
	mocks.findCaseRow.mockResolvedValue({ hash: "a1b2c3d4", id: 7 });
});

describe("PATCH /api/guilds/:guild/cases/:case", () => {
	it("sends the edit to the bot as the member, and audits what it changed", async () => {
		state.body = { reason: "Spam in #general", notify: true };

		await expect(edit(event)).resolves.toStrictEqual(outcome);
		expect(mocks.botApiFetch).toHaveBeenCalledWith(
			"333333333333333333",
			"/guilds/123456789012345678/cases/a1b2c3d4",
			{ body: { reason: "Spam in #general", notify: true }, method: "PATCH" },
		);
		expect(mocks.audit).toHaveBeenCalledOnce();
	});

	it("takes the case by its number or by its ID, and always asks the bot by the ID", async () => {
		state.body = { reason: "x" };

		await edit(event);
		expect(mocks.findCaseRow).toHaveBeenLastCalledWith("123456789012345678", {
			kind: "number",
			number: 7,
		});

		state.caseParam = "A1B2C3D4";
		await edit(event);
		expect(mocks.findCaseRow).toHaveBeenLastCalledWith("123456789012345678", {
			kind: "hash",
			hash: "a1b2c3d4",
		});
		for (const call of mocks.botApiFetch.mock.calls) {
			expect(call[1]).toBe("/guilds/123456789012345678/cases/a1b2c3d4");
		}
	});

	it("files the audit under the number of the case, whichever way it was named", async () => {
		state.body = { reason: "Spam in #general" };
		state.caseParam = "a1b2c3d4";

		await edit(event);
		expect(JSON.stringify(mocks.audit.mock.calls[0])).toContain("case.7");
	});

	it("answers 404 for a case the server does not have, without calling the bot", async () => {
		state.body = { reason: "x" };
		mocks.findCaseRow.mockResolvedValue(null);

		await expect(edit(event)).rejects.toMatchObject({
			data: { code: "notFound" },
			status: 404,
		});
		expect(mocks.botApiFetch).not.toHaveBeenCalled();
	});

	it("answers 400 with the messages of a body that is no edit, without calling the bot", async () => {
		state.body = { notify: true };

		await expect(edit(event)).rejects.toMatchObject({
			data: {
				code: "invalid",
				errors: ["body: Give at least one of reason, duration and staffNote."],
			},
			status: 400,
		});
		expect(mocks.botApiFetch).not.toHaveBeenCalled();
		expect(mocks.audit).not.toHaveBeenCalled();
	});

	it.each(["0", "-1", "1.5", "abc", "99999999999", "g1b2c3d4"])(
		"answers 404 for the case reference %s",
		async (param) => {
			state.caseParam = param;
			state.body = { reason: "x" };
			await expect(edit(event)).rejects.toMatchObject({
				data: { code: "notFound" },
				status: 404,
			});
			expect(mocks.botApiFetch).not.toHaveBeenCalled();
		},
	);

	it("keeps the messages the bot refused the body with", async () => {
		state.body = { duration: "2h" };
		mocks.botApiFetch.mockRejectedValue(
			botRefusal(400, ["duration: This case does not take a duration."]),
		);

		await expect(edit(event)).rejects.toMatchObject({
			data: { code: "invalid", errors: ["duration: This case does not take a duration."] },
			status: 400,
		});
		expect(mocks.audit).not.toHaveBeenCalled();
	});

	it.each([
		[403, "forbidden"],
		[404, "notFound"],
		[500, "unavailable"],
		[401, "unavailable"],
	])("turns the bot's %i into %s", async (status, code) => {
		state.body = { reason: "x" };
		mocks.botApiFetch.mockRejectedValue(botRefusal(status));

		await expect(edit(event)).rejects.toMatchObject({
			data: { code },
			status: status === 403 || status === 404 ? status : 502,
		});
	});

	it("answers 502 when the bot cannot be reached at all", async () => {
		state.body = { reason: "x" };
		mocks.botApiFetch.mockRejectedValue(new TypeError("fetch failed"));

		await expect(edit(event)).rejects.toMatchObject({
			data: { code: "unavailable" },
			status: 502,
		});
	});

	it("is limited to ten changes a minute", () => {
		expect(edit.options.rateLimit.limit).toBe(10);
	});
});

describe("POST /api/guilds/:guild/cases/:case/archive", () => {
	it("archives with no body as closing without a reason", async () => {
		await expect(archiveCase(requestWith(0))).resolves.toStrictEqual(outcome);
		expect(mocks.botApiFetch).toHaveBeenCalledWith(
			"333333333333333333",
			"/guilds/123456789012345678/cases/a1b2c3d4/archive",
			{ body: { notify: false, reason: null }, method: "POST" },
		);
		expect(mocks.audit).toHaveBeenCalledOnce();
	});

	it("refuses a body that is not JSON instead of reading it as empty", async () => {
		state.body = Object.assign(new Error("Invalid JSON"), { status: 400 });

		await expect(archiveCase(event)).rejects.toMatchObject({ status: 400 });
		expect(mocks.botApiFetch).not.toHaveBeenCalled();
	});

	it("sends the reason and the notice", async () => {
		state.body = { reason: "Appeal accepted", notify: true };

		await archiveCase(event);
		expect(mocks.botApiFetch.mock.calls[0]?.[2]).toStrictEqual({
			body: { notify: true, reason: "Appeal accepted" },
			method: "POST",
		});
	});

	it("answers 400 for a reason that is too long", async () => {
		state.body = { reason: "x".repeat(501) };

		await expect(archiveCase(event)).rejects.toMatchObject({
			data: { code: "invalid" },
			status: 400,
		});
		expect(mocks.botApiFetch).not.toHaveBeenCalled();
	});
});

describe("DELETE /api/guilds/:guild/cases/:case", () => {
	it("deletes through the bot, audits it and answers 204", async () => {
		mocks.botApiFetch.mockResolvedValue(undefined);

		const answered = requestWith(20);

		await expect(deleteCase(answered)).resolves.toBeNull();
		expect(mocks.botApiFetch).toHaveBeenCalledWith(
			"333333333333333333",
			"/guilds/123456789012345678/cases/a1b2c3d4",
			{ method: "DELETE" },
		);
		expect(answered.res.status).toBe(204);
		expect(mocks.audit).toHaveBeenCalledOnce();
	});

	it("audits nothing when the bot refuses", async () => {
		mocks.botApiFetch.mockRejectedValue(botRefusal(403));

		const refused = requestWith(20);

		await expect(deleteCase(refused)).rejects.toMatchObject({ data: { code: "forbidden" } });
		expect(mocks.audit).not.toHaveBeenCalled();
		expect(refused.res.status).toBe(200);
	});
});

describe("who may change a case", () => {
	it.each([
		["edit", edit],
		["archive", archiveCase],
		["delete", deleteCase],
	])("lets the %s route through a moderator", async (_name, handler) => {
		await expect(handler.options.authorize(event)).resolves.toBeUndefined();
		expect(mocks.guildManager).toHaveBeenCalledOnce();
		expect(mocks.audit).not.toHaveBeenCalled();
	});

	it.each([
		["edit", edit],
		["archive", archiveCase],
		["delete", deleteCase],
	])(
		"refuses the %s route below the moderator level, and audits the refusal",
		async (_n, handler) => {
			mocks.isCaseModerator.mockReturnValue(false);

			await expect(handler.options.authorize(event)).rejects.toMatchObject({
				status: 403,
				data: { code: "forbidden" },
			});
			expect(mocks.audit).toHaveBeenCalledOnce();
		},
	);

	it("keeps the dashboard's own check first: whoever may not open it is refused before the level", async () => {
		mocks.guildManager.mockRejectedValue(
			Object.assign(new Error("Forbidden"), { status: 403 }),
		);

		await expect(edit.options.authorize(event)).rejects.toMatchObject({ status: 403 });
		expect(mocks.isCaseModerator).not.toHaveBeenCalled();
	});
});

describe("what the audit keeps of a change", () => {
	it("keeps the text of the note of the moderators out of the feed", async () => {
		state.body = { staffNote: "Seen twice" };
		mocks.botApiFetch.mockResolvedValue({
			changes: [{ field: "staffNote", before: "Old note", after: "Seen twice" }],
			warnings: [],
		});

		await edit(event);
		const recorded = JSON.stringify(mocks.audit.mock.calls[0]);
		expect(recorded).not.toContain("Seen twice");
		expect(recorded).not.toContain("Old note");
		expect(recorded).toContain("(note, edited)");
	});

	it("still records that a note was set or removed", async () => {
		state.body = { staffNote: "Seen twice" };
		mocks.botApiFetch.mockResolvedValue({
			changes: [{ field: "staffNote", before: null, after: "Seen twice" }],
			warnings: [],
		});
		await edit(event);
		expect(JSON.stringify(mocks.audit.mock.calls[0])).toContain('"value":"(note)"');

		mocks.audit.mockReset();
		mocks.botApiFetch.mockResolvedValue({
			changes: [{ field: "staffNote", before: "Seen twice", after: null }],
			warnings: [],
		});
		await edit(event);
		expect(JSON.stringify(mocks.audit.mock.calls[0])).toContain('"from":"(note)"');
	});
});

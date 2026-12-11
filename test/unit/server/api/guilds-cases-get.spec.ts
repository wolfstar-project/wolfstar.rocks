import type { H3Event } from "h3";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
	state,
	mockReadCaseDetail,
	mockGetGuild,
	mockCanManage,
	mockGetCurrentMember,
	mockIsCaseModerator,
} = vi.hoisted(() => {
	// `seconds` is an auto import of the route, so it is read from the globals.
	Object.assign(globalThis, { seconds: (value: number) => value * 1000 });
	return {
		state: { caseParam: "7" },
		mockReadCaseDetail: vi.fn(),
		mockGetGuild: vi.fn(),
		mockCanManage: vi.fn(),
		mockGetCurrentMember: vi.fn(),
		mockIsCaseModerator: vi.fn(),
	};
});

vi.mock("#server/utils/wrappedEventHandler", () => ({
	defineWrappedResponseHandler: (fn: unknown, options: unknown) =>
		Object.assign(fn as object, { options }),
}));
vi.mock("#server/utils/shared", () => ({ getGuildParam: () => "123456789012345678" }));
vi.mock("#server/utils/discord/index", () => ({
	getGuild: mockGetGuild,
	getCurrentMember: mockGetCurrentMember,
	canManage: mockCanManage,
}));
vi.mock("#server/database/settings/functions", () => ({
	readSettings: vi.fn().mockResolvedValue({ rolesModerator: [], rolesAdmin: [] }),
}));
vi.mock("#server/utils/discord/admin", () => ({ memberPermissions: () => 0n }));
vi.mock("#server/utils/moderation/access", () => ({ isCaseModerator: mockIsCaseModerator }));
vi.mock("#server/utils/moderation/case-detail", () => ({ readCaseDetail: mockReadCaseDetail }));
vi.mock("nuxt/server", () => ({ getRouterParam: () => state.caseParam }));
vi.mock("evlog", () => ({
	useLogger: vi.fn().mockReturnValue({ set: vi.fn(), error: vi.fn() }),
	createError: vi.fn((opts: Record<string, unknown>) =>
		Object.assign(new Error(String(opts["message"])), opts),
	),
}));
vi.mock("nitro", () => ({ defineRouteMeta: vi.fn() }));

import handler from "#server/api/guilds/[guild]/cases/[case].get";

type Handler = ((event: H3Event) => Promise<unknown>) & {
	options: { authorize: (event: H3Event) => Promise<void> };
};
const callHandler = handler as unknown as Handler;
const event = {} as H3Event;

describe("GET /api/guilds/:guild/cases/:case", () => {
	beforeEach(() => {
		state.caseParam = "7";
		mockReadCaseDetail
			.mockReset()
			.mockResolvedValue({ id: "a1b2c3d4", caseNumber: 7, edits: [] });
		mockGetGuild.mockResolvedValue({ id: "123456789012345678", owner_id: "1" });
		mockGetCurrentMember.mockResolvedValue({ user: { id: "333333333333333333" }, roles: [] });
		mockIsCaseModerator.mockReset().mockReturnValue(true);
		mockCanManage.mockResolvedValue(undefined);
	});

	it("answers the case of the server, named by its number", async () => {
		await expect(callHandler(event)).resolves.toStrictEqual({
			id: "a1b2c3d4",
			caseNumber: 7,
			edits: [],
		});
		expect(mockReadCaseDetail).toHaveBeenCalledWith(
			"123456789012345678",
			{ kind: "number", number: 7 },
			{ includeStaffNote: true },
		);
	});

	it("answers the case named by its ID, in any letter case", async () => {
		state.caseParam = "A1B2C3D4";

		await callHandler(event);
		expect(mockReadCaseDetail).toHaveBeenCalledWith(
			"123456789012345678",
			{ kind: "hash", hash: "a1b2c3d4" },
			{ includeStaffNote: true },
		);
	});

	it("leaves the note out for a member below the moderator level", async () => {
		mockIsCaseModerator.mockReturnValue(false);

		await callHandler(event);
		expect(mockReadCaseDetail).toHaveBeenCalledWith(
			"123456789012345678",
			{ kind: "number", number: 7 },
			{ includeStaffNote: false },
		);
	});

	it.each(["0", "-1", "1.5", "abc", "99999999999", "g1b2c3d4", "1b2c3d4e", "a1b2c3d"])(
		"answers 404 for the case reference %s without reading anything",
		async (param) => {
			state.caseParam = param;
			await expect(callHandler(event)).rejects.toMatchObject({ status: 404 });
			expect(mockReadCaseDetail).not.toHaveBeenCalled();
		},
	);

	it("answers 404 when the server has no such case", async () => {
		mockReadCaseDetail.mockResolvedValue(null);
		await expect(callHandler(event)).rejects.toMatchObject({ status: 404 });
	});

	it("checks the manage permission in `authorize`", async () => {
		mockCanManage.mockRejectedValueOnce(Object.assign(new Error("Forbidden"), { status: 403 }));

		await expect(callHandler.options.authorize(event)).rejects.toMatchObject({ status: 403 });
		expect(mockCanManage).toHaveBeenCalledOnce();
	});
});

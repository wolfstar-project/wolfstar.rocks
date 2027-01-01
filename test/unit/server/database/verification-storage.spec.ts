import { beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => {
	const tx = { execute: vi.fn(), orm: { transaction: true } };
	return {
		sql: vi.fn((_strings: TemplateStringsArray, ...values: unknown[]) => ({
			affectedCount: () => ({ build: () => ({ values }) }),
		})),
		tx,
	};
});
vi.mock("#server/database/prisma", () => ({
	db: {
		raw: { sql: database.sql },
		transaction: (run: (tx: unknown) => unknown) => run(database.tx),
	},
}));

import {
	countVerificationMembers,
	fetchVerificationMemberPage,
	fetchLatestVerificationMember,
	VerificationQueueWindow,
	toVerificationMember,
} from "#server/database/settings/verification/members";
import {
	fetchVerificationRequestRow,
	insertVerificationRequest,
	VERIFICATION_REQUEST_CHANNEL,
	notifyVerificationRequest,
	submitVerificationRequest,
} from "#server/database/settings/verification/requests";
import {
	fetchVerificationRuleRows,
	insertVerificationRule,
	patchVerificationRule,
	removeVerificationRule,
} from "#server/database/settings/verification/rules";
import { isOnJoinGuardSharedBanList } from "#server/database/settings/verification/shared-bans";

const GUILD = "100000000000000000";
const USER = "300000000000000001";
const MOD = "100000000000000002";
const NOW = Date.parse("2026-11-05T12:00:00.000Z");

function ruleRow(overrides: Record<string, unknown> = {}) {
	return {
		id: 2n,
		guildId: BigInt(GUILD),
		name: "Raid",
		enabled: true,
		accountAgeMax: 604_800,
		defaultAvatar: true,
		generatedName: false,
		nameContains: null,
		unverifiedBot: false,
		verify: true,
		roleId: 234567890123456789n,
		directMessage: false,
		alertChannelId: null,
		hardAction: null,
		createdAt: "2026-11-01 10:00:00.000",
		...overrides,
	};
}

function memberRow(overrides: Record<string, unknown> = {}) {
	return {
		id: 9n,
		guildId: BigInt(GUILD),
		userId: BigInt(USER),
		flagged: true,
		ruleId: 2n,
		ruleName: "Raid",
		stageId: 4n,
		stageName: "Trust check",
		stageStartedAt: "2026-11-05 11:00:00.000",
		attempts: 1,
		passedStages: [3n, null],
		status: "Waiting",
		resolution: null,
		moderatorId: null,
		caseId: null,
		accountCreatedAt: "2026-11-04 08:00:00.000",
		defaultAvatar: true,
		generatedName: false,
		trust: null,
		linkedAccounts: 0,
		createdAt: "2026-11-05 11:00:00.000",
		expiresAt: "2026-11-06 11:00:00.000",
		resolvedAt: null,
		...overrides,
	};
}

/** A query of the ORM that records what it was asked and answers `rows`. */
function query(rows: unknown[]) {
	const calls: { where: unknown[]; orderBy: number; limit: number | null } = {
		where: [],
		orderBy: 0,
		limit: null,
	};
	const chain = {
		where: vi.fn((filter: unknown) => {
			calls.where.push(filter);
			return chain;
		}),
		orderBy: vi.fn(() => {
			calls.orderBy++;
			return chain;
		}),
		limit: vi.fn((limit: number) => {
			calls.limit = limit;
			return chain;
		}),
		all: vi.fn().mockResolvedValue(rows),
	};
	return { chain, calls };
}

beforeEach(() => vi.clearAllMocks());

describe("the rules", () => {
	it("are read oldest first, with their IDs as text and their time in milliseconds", async () => {
		const { chain } = query([ruleRow({ id: 10n }), ruleRow()]);
		const orm = { public: { GuildVerificationRule: { where: vi.fn(() => chain) } } };

		const rules = await fetchVerificationRuleRows(orm as never, GUILD);

		expect(orm.public.GuildVerificationRule.where).toHaveBeenCalledWith({
			guildId: BigInt(GUILD),
		});
		expect(rules.map((rule) => rule.id)).toStrictEqual(["2", "10"]);
		expect(rules[0]).toStrictEqual({
			id: "2",
			name: "Raid",
			enabled: true,
			accountAgeMax: 604_800,
			defaultAvatar: true,
			generatedName: false,
			nameContains: null,
			unverifiedBot: false,
			verify: true,
			roleId: "234567890123456789",
			directMessage: false,
			alertChannelId: null,
			hardAction: null,
			createdAt: Date.parse("2026-11-01T10:00:00.000Z"),
		});
	});

	it("are created with the guild's row, the IDs as bigint", async () => {
		const upsert = vi.fn();
		const create = vi.fn().mockResolvedValue(ruleRow());
		const orm = { public: { Guild: { upsert }, GuildVerificationRule: { create } } };

		await insertVerificationRule(orm as never, GUILD, {
			name: "Raid",
			enabled: true,
			accountAgeMax: 604_800,
			defaultAvatar: true,
			generatedName: false,
			nameContains: null,
			unverifiedBot: false,
			verify: true,
			roleId: "234567890123456789",
			directMessage: false,
			alertChannelId: null,
			hardAction: null,
		});

		expect(upsert).toHaveBeenCalledWith({
			create: { id: BigInt(GUILD), language: "en-US" },
			update: { id: BigInt(GUILD) },
		});
		expect(create).toHaveBeenCalledWith(
			expect.objectContaining({
				guildId: BigInt(GUILD),
				roleId: 234567890123456789n,
				alertChannelId: null,
				name: "Raid",
			}),
		);
	});

	it("are edited and deleted in their guild only, and not at all for an ID that is not one", async () => {
		const updateAndCount = vi.fn().mockResolvedValue(1);
		const deleteAndCount = vi.fn().mockResolvedValue(0);
		const where = vi.fn(() => ({ updateAndCount, deleteAndCount }));
		const orm = { public: { GuildVerificationRule: { where } } };

		expect(
			await patchVerificationRule(orm as never, GUILD, "2", {
				alertChannelId: "400000000000000001",
			}),
		).toBe(true);
		expect(where).toHaveBeenCalledWith({ id: 2n, guildId: BigInt(GUILD) });
		expect(updateAndCount).toHaveBeenCalledWith({ alertChannelId: 400000000000000001n });

		expect(await removeVerificationRule(orm as never, GUILD, "2")).toBe(false);
		expect(await patchVerificationRule(orm as never, GUILD, "abc", {})).toBe(false);
		expect(await removeVerificationRule(orm as never, GUILD, "-1")).toBe(false);
		expect(where).toHaveBeenCalledTimes(2);
	});
});

describe("the queue", () => {
	it("reads a row with its times in milliseconds", () => {
		expect(toVerificationMember(memberRow() as never)).toStrictEqual({
			id: "9",
			guildId: GUILD,
			userId: USER,
			flagged: true,
			ruleId: "2",
			ruleName: "Raid",
			stageId: "4",
			stageName: "Trust check",
			stageStartedAt: Date.parse("2026-11-05T11:00:00.000Z"),
			attempts: 1,
			passedStages: ["3"],
			status: "Waiting",
			resolution: null,
			moderatorId: null,
			caseId: null,
			accountCreatedAt: Date.parse("2026-11-04T08:00:00.000Z"),
			defaultAvatar: true,
			generatedName: false,
			trust: null,
			linkedAccounts: 0,
			createdAt: Date.parse("2026-11-05T11:00:00.000Z"),
			expiresAt: Date.parse("2026-11-06T11:00:00.000Z"),
			resolvedAt: null,
		});
	});

	it("reads who waits the flagged ones first, each newest first, whatever their age", async () => {
		const waiting = [
			memberRow({ id: 9n }),
			memberRow({ id: 7n }),
			memberRow({ flagged: false, id: 8n }),
			memberRow({ flagged: false, id: 6n }),
		];
		// The guild, as the database answers it: by flag, after the cursor, newest first.
		const orm = {
			public: {
				VerificationMember: {
					where: (filter: { flagged: boolean }) => {
						expect(filter).toMatchObject({ guildId: BigInt(GUILD), status: "Waiting" });
						let rows = waiting.filter((row) => row.flagged === filter.flagged);
						const chain = {
							all: () => Promise.resolve(rows),
							limit: (limit: number) => {
								rows = rows.slice(0, limit);
								return chain;
							},
							orderBy: () => chain,
							where: (after: (row: unknown) => bigint) => {
								const id = after({ id: { lt: (value: bigint) => value } });
								rows = rows.filter((row) => row.id < id);
								return chain;
							},
						};
						return chain;
					},
				},
			},
		};
		const read = (cursor?: string) =>
			fetchVerificationMemberPage(orm as never, GUILD, {
				status: "Waiting",
				cursor,
				now: NOW,
				limit: 3,
			});

		const first = await read();
		expect(first.rows.map((row) => row.id)).toStrictEqual(["9", "7", "8"]);
		expect(first.nextCursor).toBe("0-8");

		const second = await read("0-8");
		expect(second.rows.map((row) => row.id)).toStrictEqual(["6"]);
		expect(second.nextCursor).toBeNull();

		expect((await read("1-9")).rows.map((row) => row.id)).toStrictEqual(["7", "8", "6"]);
		expect((await read("9")).rows).toStrictEqual([]);
	});

	it("reads every status for all, and ends on the last page", async () => {
		const { chain, calls } = query([memberRow()]);
		const orm = { public: { VerificationMember: chain } };

		const page = await fetchVerificationMemberPage(orm as never, GUILD, {
			status: "all",
			cursor: "10",
			now: NOW,
		});

		expect(calls.where[0]).toStrictEqual({ guildId: BigInt(GUILD) });
		// The other statuses stay in the last 7 days, and after the cursor.
		expect(calls.where).toHaveLength(3);
		expect(page.nextCursor).toBeNull();
	});

	it("reads nothing after a cursor that is not a row ID", async () => {
		const where = vi.fn();
		const orm = { public: { VerificationMember: { where } } };

		expect(
			await fetchVerificationMemberPage(orm as never, GUILD, {
				status: "all",
				cursor: "x",
				now: NOW,
			}),
		).toStrictEqual({ rows: [], nextCursor: null });
		expect(where).not.toHaveBeenCalled();
	});

	it("counts the 7 days by status, Left in all only, and everyone who waits under Waiting", async () => {
		const scoped = {
			aggregate: vi.fn().mockResolvedValue([
				{ status: "Waiting", total: 3 },
				{ status: "Verified", total: 4 },
				{ status: "Failed", total: 1 },
				{ status: "Kicked", total: 2 },
				{ status: "Left", total: 5 },
			]),
			groupBy: vi.fn(() => scoped),
			where: vi.fn(() => scoped),
		};
		const where = vi.fn((filter: { status?: string }) =>
			// The count of who waits now reads no time:
			filter.status === "Waiting"
				? { aggregate: vi.fn().mockResolvedValue({ total: 6 }) }
				: scoped,
		);
		const orm = { public: { VerificationMember: { where } } };

		expect(await countVerificationMembers(orm as never, GUILD, NOW)).toStrictEqual({
			counts: { Waiting: 6, Verified: 4, Failed: 1, Kicked: 2, Banned: 0, all: 15 },
			waiting: 6,
		});
		expect(VerificationQueueWindow).toBe(7 * 86_400_000);
	});

	it("reads the latest row of a member, none when they never had one", async () => {
		const { chain, calls } = query([memberRow({ status: "Left" })]);
		const orm = { public: { VerificationMember: chain } };

		expect((await fetchLatestVerificationMember(orm as never, GUILD, USER))?.status).toBe(
			"Left",
		);
		expect(calls.where[0]).toStrictEqual({ guildId: BigInt(GUILD), userId: BigInt(USER) });
		expect(calls.limit).toBe(1);

		chain.all.mockResolvedValueOnce([]);
		expect(await fetchLatestVerificationMember(orm as never, GUILD, USER)).toBeNull();
	});
});

describe("the requests", () => {
	it("are written with what each kind needs", async () => {
		const create = vi.fn().mockResolvedValue({ id: 55n });
		const orm = { public: { VerificationRequest: { create } } };

		expect(
			await insertVerificationRequest(orm as never, {
				kind: "Trust",
				guildId: GUILD,
				userId: USER,
				memberRowId: "9",
				stageId: "4",
				trust: 2,
				linkedAccounts: 1,
			}),
		).toBe("55");
		await insertVerificationRequest(orm as never, {
			kind: "Captcha",
			guildId: GUILD,
			userId: USER,
			memberRowId: "9",
			stageId: "4",
		});
		await insertVerificationRequest(orm as never, {
			kind: "Kick",
			guildId: GUILD,
			userId: USER,
			memberRowId: "9",
			moderatorId: MOD,
			reason: "raid",
		});

		expect(create.mock.calls.map(([data]) => data)).toStrictEqual([
			{
				guildId: BigInt(GUILD),
				kind: "Trust",
				userId: BigInt(USER),
				memberRowId: 9n,
				stageId: 4n,
				trust: 2,
				linkedAccounts: 1,
			},
			{
				guildId: BigInt(GUILD),
				kind: "Captcha",
				userId: BigInt(USER),
				memberRowId: 9n,
				stageId: 4n,
			},
			{
				guildId: BigInt(GUILD),
				kind: "Kick",
				userId: BigInt(USER),
				memberRowId: 9n,
				moderatorId: BigInt(MOD),
				reason: "raid",
			},
		]);
	});

	it("announces the ID of the request, alone, on the channel the bot listens on", async () => {
		const execute = vi.fn();

		await notifyVerificationRequest({ execute }, "55");

		expect(VERIFICATION_REQUEST_CHANNEL).toBe("verification_request");
		expect(execute).toHaveBeenCalledExactlyOnceWith({ values: ["verification_request", "55"] });
	});

	it("is written and announced in one transaction", async () => {
		const create = vi.fn().mockResolvedValue({ id: 56n });
		Object.assign(database.tx.orm, { public: { VerificationRequest: { create } } });

		const id = await submitVerificationRequest({
			kind: "Verify",
			guildId: GUILD,
			userId: USER,
			memberRowId: "9",
			moderatorId: MOD,
		});

		expect(id).toBe("56");
		expect(create).toHaveBeenCalledOnce();
		expect(database.tx.execute).toHaveBeenCalledExactlyOnceWith({
			values: ["verification_request", "56"],
		});
	});

	it("is read in its guild, and only as the member's own for the page", async () => {
		const first = vi.fn().mockResolvedValue({
			id: 55n,
			kind: "Trust",
			userId: BigInt(USER),
			processedAt: "2026-11-05 12:00:01.000",
			error: "NotMember: The member is not in the guild.",
		});
		const orm = { public: { VerificationRequest: { first } } };

		expect(await fetchVerificationRequestRow(orm as never, GUILD, "55")).toStrictEqual({
			id: "55",
			kind: "Trust",
			userId: USER,
			processed: true,
			error: "NotMember: The member is not in the guild.",
		});
		expect(first).toHaveBeenLastCalledWith({ id: 55n, guildId: BigInt(GUILD) });

		await fetchVerificationRequestRow(orm as never, GUILD, "55", { userId: USER });
		expect(first).toHaveBeenLastCalledWith({
			id: 55n,
			guildId: BigInt(GUILD),
			userId: BigInt(USER),
		});

		// A moderator's request about the member is not theirs to read.
		first.mockResolvedValueOnce({
			id: 56n,
			kind: "Kick",
			userId: BigInt(USER),
			processedAt: null,
			error: null,
		});
		expect(
			await fetchVerificationRequestRow(orm as never, GUILD, "56", { userId: USER }),
		).toBeNull();

		expect(await fetchVerificationRequestRow(orm as never, GUILD, "nope")).toBeNull();
		expect(first).toHaveBeenCalledTimes(3);
	});
});

describe("the shared ban list", () => {
	it("is looked up by the account", async () => {
		const first = vi
			.fn()
			.mockResolvedValueOnce({ userId: BigInt(USER) })
			.mockResolvedValueOnce(null);
		const orm = { public: { JoinGuardSharedBan: { first } } };

		expect(await isOnJoinGuardSharedBanList(orm as never, USER)).toBe(true);
		expect(await isOnJoinGuardSharedBanList(orm as never, USER)).toBe(false);
		expect(first).toHaveBeenCalledWith({ userId: BigInt(USER) });
	});
});

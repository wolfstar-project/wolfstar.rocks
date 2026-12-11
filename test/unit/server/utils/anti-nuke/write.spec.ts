import { describe, expect, it, vi, beforeEach } from "vitest";

// Every write holds the advisory lock of the guild, takes the immune users
// from the table in the same transaction, and tells the bot before it commits.
const database = vi.hoisted(() => {
	const order: string[] = [];
	const tx = {
		execute: vi.fn(async () => {
			order.push("lock");
		}),
		orm: { transaction: true },
	};
	return {
		lockQuery: vi.fn((_strings: TemplateStringsArray, ..._keys: unknown[]) => ({
			affectedCount: () => ({ build: () => ({}) }),
		})),
		order,
		tx,
	};
});
vi.mock("#server/database/prisma", () => ({
	db: {
		orm: { outside: true },
		raw: { sql: database.lockQuery },
		transaction: (run: (tx: typeof database.tx) => unknown) => run(database.tx),
	},
}));

const storage = vi.hoisted(() => ({
	fetchAntiNukeImmuneUsers: vi.fn(),
	fetchAntiNukePolicies: vi.fn(),
	removeAntiNukePolicy: vi.fn(),
	upsertAntiNukePolicy: vi.fn(),
}));
vi.mock("#server/database/settings/antinuke/storage", () => storage);

const notify = vi.hoisted(() => ({ notifyGuildSettingsUpdate: vi.fn() }));
vi.mock("#server/database/settings/notify", () => notify);

import {
	antiNukeWriteCheck,
	restoreAntiNukePolicy,
	setAntiNukePolicy,
} from "#server/utils/anti-nuke/write";
import { antiNukeErrors } from "#shared/errors";
import { DEFAULT_ANTI_NUKE_POLICIES } from "#shared/utils/anti-nuke";

const GUILD = "123456789012345678";
const OWNER = "100000000000000001";
const IMMUNE = "100000000000000002";
const ADMIN = "100000000000000003";

const DATA = {
	duration: null,
	enabled: true,
	punishment: "Kick",
	threshold: 3,
	window: 30,
} as const;

async function codeOf(promise: Promise<unknown>) {
	const error = (await promise.catch((caught: unknown) => caught)) as { code?: string };
	return error?.code;
}

beforeEach(() => {
	vi.clearAllMocks();
	database.order.length = 0;
	storage.fetchAntiNukeImmuneUsers.mockImplementation(async () => {
		database.order.push("read immune users");
		return [IMMUNE];
	});
	storage.fetchAntiNukePolicies.mockResolvedValue([]);
	storage.upsertAntiNukePolicy.mockImplementation(
		async (_orm: unknown, _guild: string, category: string, data: object) => ({
			...data,
			category,
		}),
	);
	storage.removeAntiNukePolicy.mockResolvedValue(true);
});

describe("setAntiNukePolicy", () => {
	it("writes the policy of the owner, and tells the bot in the same transaction", async () => {
		const change = await setAntiNukePolicy(
			GUILD,
			{ ownerId: OWNER, userId: OWNER },
			"Channels",
			DATA,
		);

		expect(change.after).toMatchObject({ category: "Channels", threshold: 3 });
		expect(change.before).toBeNull();
		expect(storage.upsertAntiNukePolicy).toHaveBeenCalledWith(
			database.tx.orm,
			GUILD,
			"Channels",
			DATA,
		);
		expect(notify.notifyGuildSettingsUpdate).toHaveBeenCalledWith(database.tx, GUILD, [
			"antiNukePolicies",
		]);
	});

	it("writes the policy of an immune user", async () => {
		await expect(
			setAntiNukePolicy(GUILD, { ownerId: OWNER, userId: IMMUNE }, "Roles", DATA),
		).resolves.toMatchObject({ after: { category: "Roles" } });
	});

	it("refuses an administrator who is not immune, and writes nothing", async () => {
		const code = await codeOf(
			setAntiNukePolicy(GUILD, { ownerId: OWNER, userId: ADMIN }, "Roles", DATA),
		);

		expect(code).toBe(antiNukeErrors.NOT_TRUSTED.code);
		expect(storage.upsertAntiNukePolicy).not.toHaveBeenCalled();
		expect(notify.notifyGuildSettingsUpdate).not.toHaveBeenCalled();
	});

	it("takes the lock before it reads who is immune, and reads it in the writing transaction", async () => {
		await setAntiNukePolicy(GUILD, { ownerId: OWNER, userId: IMMUNE }, "Roles", DATA);

		expect(database.order).toEqual(["lock", "read immune users"]);
		expect(storage.fetchAntiNukeImmuneUsers).toHaveBeenCalledWith(database.tx.orm, GUILD);
	});

	it("goes by the table, not by what the page loaded: a user the owner removed is refused", async () => {
		// The page was loaded while the user was immune; the owner removed them since.
		storage.fetchAntiNukeImmuneUsers.mockResolvedValue([]);

		const code = await codeOf(
			setAntiNukePolicy(GUILD, { ownerId: OWNER, userId: IMMUNE }, "Roles", DATA),
		);

		expect(code).toBe(antiNukeErrors.NOT_TRUSTED.code);
	});
});

describe("restoreAntiNukePolicy", () => {
	it("deletes the row of the category and tells the bot", async () => {
		storage.fetchAntiNukePolicies.mockResolvedValue([
			{ ...DEFAULT_ANTI_NUKE_POLICIES.Members, threshold: 9 },
		]);

		const change = await restoreAntiNukePolicy(
			GUILD,
			{ ownerId: OWNER, userId: OWNER },
			"Members",
		);

		expect(change).toMatchObject({
			after: null,
			before: { category: "Members", threshold: 9 },
		});
		expect(storage.removeAntiNukePolicy).toHaveBeenCalledWith(
			database.tx.orm,
			GUILD,
			"Members",
		);
		expect(notify.notifyGuildSettingsUpdate).toHaveBeenCalledOnce();
	});

	it("answers that a category on the default has nothing to restore", async () => {
		const code = await codeOf(
			restoreAntiNukePolicy(GUILD, { ownerId: OWNER, userId: OWNER }, "Members"),
		);

		expect(code).toBe(antiNukeErrors.UNKNOWN_POLICY.code);
		expect(notify.notifyGuildSettingsUpdate).not.toHaveBeenCalled();
	});

	it("refuses an administrator who is not immune", async () => {
		const code = await codeOf(
			restoreAntiNukePolicy(GUILD, { ownerId: OWNER, userId: ADMIN }, "Members"),
		);

		expect(code).toBe(antiNukeErrors.NOT_TRUSTED.code);
		expect(storage.removeAntiNukePolicy).not.toHaveBeenCalled();
	});
});

describe("antiNukeWriteCheck", () => {
	const run = (keys: string[], userId: string) => {
		const check = antiNukeWriteCheck(GUILD, keys, OWNER, userId);
		if (check === null) throw new Error("expected a check");
		return check(database.tx as never);
	};

	it("is no check for a write that changes no key of the Anti-Nuke", () => {
		expect(antiNukeWriteCheck(GUILD, ["modulesAutomod"], OWNER, ADMIN)).toBeNull();
	});

	it("refuses an administrator who is not immune", async () => {
		expect(await codeOf(run(["antiNukeEnabled"], ADMIN))).toBe(antiNukeErrors.NOT_TRUSTED.code);
	});

	it("lets an immune user change the settings", async () => {
		await expect(
			run(["antiNukeEnabled", "antiNukeLogChannel"], IMMUNE),
		).resolves.toBeUndefined();
	});

	it("refuses an immune user who changes the immune lists", async () => {
		expect(await codeOf(run(["antiNukeImmuneUsers"], IMMUNE))).toBe(
			antiNukeErrors.OWNER_ONLY.code,
		);
		expect(await codeOf(run(["antiNukeImmuneRoles"], IMMUNE))).toBe(
			antiNukeErrors.OWNER_ONLY.code,
		);
	});

	it("lets the owner change the immune lists", async () => {
		await expect(
			run(["antiNukeImmuneUsers", "antiNukeImmuneRoles"], OWNER),
		).resolves.toBeUndefined();
	});

	it("reads who is immune from the table, under the lock, in the transaction it was given", async () => {
		await run(["antiNukeEnabled"], IMMUNE);

		expect(database.order).toEqual(["lock", "read immune users"]);
		expect(storage.fetchAntiNukeImmuneUsers).toHaveBeenCalledWith(database.tx.orm, GUILD);
	});
});

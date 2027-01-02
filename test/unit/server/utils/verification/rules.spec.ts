import type { VerificationRule, VerificationRuleInput } from "#shared/utils/verification";
import { beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => {
	const tx = { execute: vi.fn(), orm: { transaction: true } };
	return {
		db: {
			orm: { root: true },
			raw: {
				sql: () => ({ affectedCount: () => ({ build: () => "lock" }) }),
			},
			transaction: (run: (tx: unknown) => unknown) => run(tx),
		},
		tx,
	};
});
vi.mock("#server/database/prisma", () => ({ db: database.db }));

const storage = vi.hoisted(() => ({
	fetchVerificationRuleRows: vi.fn(),
	insertVerificationRule: vi.fn(),
	patchVerificationRule: vi.fn(),
	removeVerificationRule: vi.fn(),
}));
vi.mock("#server/database/settings/verification/rules", () => storage);

import {
	createVerificationRule,
	deleteVerificationRule,
	VerificationRuleError,
	updateVerificationRule,
} from "#server/utils/verification/rules";

const GUILD = "100000000000000000";

function input(overrides: Partial<VerificationRuleInput> = {}): VerificationRuleInput {
	return {
		name: "Raid",
		enabled: true,
		accountAgeMax: 604_800,
		defaultAvatar: false,
		generatedName: false,
		nameContains: null,
		unverifiedBot: false,
		verify: true,
		roleId: null,
		directMessage: false,
		alertChannelId: null,
		hardAction: null,
		...overrides,
	};
}

function stored(id: string, overrides: Partial<VerificationRuleInput> = {}): VerificationRule {
	return { ...input(overrides), id, createdAt: 0 };
}

async function failure(promise: Promise<unknown>) {
	try {
		await promise;
	} catch (error) {
		return error as VerificationRuleError;
	}
	throw new Error("expected the write to fail");
}

beforeEach(() => {
	vi.clearAllMocks();
	storage.fetchVerificationRuleRows.mockResolvedValue([]);
	storage.insertVerificationRule.mockImplementation((_orm, _guild, data: VerificationRuleInput) =>
		Promise.resolve({ ...data, id: "1", createdAt: 0 }),
	);
	storage.patchVerificationRule.mockResolvedValue(true);
	storage.removeVerificationRule.mockResolvedValue(true);
});

describe("createVerificationRule", () => {
	it("writes the rule under the guild's lock, in the transaction", async () => {
		const rule = await createVerificationRule(GUILD, input());

		expect(rule.id).toBe("1");
		expect(database.tx.execute).toHaveBeenCalledWith("lock");
		expect(storage.fetchVerificationRuleRows).toHaveBeenCalledWith(database.tx.orm, GUILD);
		expect(storage.insertVerificationRule).toHaveBeenCalledWith(
			database.tx.orm,
			GUILD,
			input(),
		);
	});

	it("refuses a rule the bot could not run, with its problem, before writing", async () => {
		const error = await failure(createVerificationRule(GUILD, input({ verify: false })));

		expect(error).toBeInstanceOf(VerificationRuleError);
		expect(error).toMatchObject({ code: "invalid", problem: "actions" });
		expect(storage.insertVerificationRule).not.toHaveBeenCalled();
	});

	it("refuses an eleventh rule", async () => {
		storage.fetchVerificationRuleRows.mockResolvedValue(
			Array.from({ length: 10 }, (_, index) =>
				stored(String(index + 1), { name: `R${index}` }),
			),
		);

		expect(await failure(createVerificationRule(GUILD, input()))).toMatchObject({
			code: "limit",
		});
	});

	it("refuses a name another rule has, whatever its case", async () => {
		storage.fetchVerificationRuleRows.mockResolvedValue([stored("1", { name: "RAID" })]);

		expect(await failure(createVerificationRule(GUILD, input()))).toMatchObject({
			code: "nameTaken",
		});
	});

	it("reads the unique index of the names as a name taken", async () => {
		storage.insertVerificationRule.mockRejectedValue(
			new Error("insert failed", {
				cause: new Error(
					'duplicate key value violates unique constraint "GuildVerificationRule_guild_id_lower_name_key"',
				),
			}),
		);

		expect(await failure(createVerificationRule(GUILD, input()))).toMatchObject({
			code: "nameTaken",
		});
	});

	it("lets any other failure of the database through", async () => {
		const error = new Error("connection lost");
		storage.insertVerificationRule.mockRejectedValue(error);

		expect(await failure(createVerificationRule(GUILD, input()))).toBe(error);
	});
});

describe("updateVerificationRule", () => {
	beforeEach(() => {
		storage.fetchVerificationRuleRows.mockResolvedValue([
			stored("1"),
			stored("2", { name: "Bots", unverifiedBot: true }),
		]);
	});

	it("writes only what changes, and answers the rule before and after", async () => {
		const change = await updateVerificationRule(GUILD, "1", { enabled: false, name: "Raid" });

		expect(change.changed).toStrictEqual(["enabled"]);
		expect(change.after.enabled).toBe(false);
		expect(change.before.enabled).toBe(true);
		expect(storage.patchVerificationRule).toHaveBeenCalledWith(database.tx.orm, GUILD, "1", {
			enabled: false,
		});
	});

	it("writes nothing when nothing changes", async () => {
		const change = await updateVerificationRule(GUILD, "1", { enabled: true });

		expect(change.changed).toStrictEqual([]);
		expect(storage.patchVerificationRule).not.toHaveBeenCalled();
	});

	it("checks the rule the change makes with the stored fields", async () => {
		expect(
			await failure(updateVerificationRule(GUILD, "1", { hardAction: "Ban" })),
		).toMatchObject({
			code: "invalid",
			problem: "hardActionConflict",
		});
		expect(
			await updateVerificationRule(GUILD, "1", { hardAction: "Ban", verify: false }),
		).toMatchObject({ changed: ["hardAction", "verify"] });
	});

	it("refuses a name another rule has, and a rule the guild does not have", async () => {
		expect(await failure(updateVerificationRule(GUILD, "1", { name: "bots" }))).toMatchObject({
			code: "nameTaken",
		});
		expect(await failure(updateVerificationRule(GUILD, "3", { enabled: false }))).toMatchObject(
			{
				code: "unknown",
			},
		);
	});
});

describe("deleteVerificationRule", () => {
	it("answers the rule it deleted, and refuses one the guild does not have", async () => {
		storage.fetchVerificationRuleRows.mockResolvedValue([stored("1")]);

		expect((await deleteVerificationRule(GUILD, "1")).name).toBe("Raid");
		expect(storage.removeVerificationRule).toHaveBeenCalledWith(database.tx.orm, GUILD, "1");
		expect(await failure(deleteVerificationRule(GUILD, "2"))).toMatchObject({
			code: "unknown",
		});
	});
});

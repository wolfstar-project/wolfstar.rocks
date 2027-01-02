import { beforeEach, describe, expect, it, vi } from "vitest";

// vi.hoisted() ensures globals are present before the route module is evaluated.
const { mocks } = vi.hoisted(() => {
	const mocks = {
		audit: vi.fn(),
		body: { data: [] as unknown[] } as unknown,
		immuneUsers: [] as string[],
		member: { user: { id: "100000000000000003", username: "alice" } },
		submit: vi.fn(),
		write: vi.fn(),
	};

	const globals = globalThis as Record<string, unknown>;
	globals.defineWrappedResponseHandler = (fn: unknown) => fn;
	globals.readValidatedBody = (_event: unknown, validate: (value: unknown) => unknown) =>
		Promise.resolve(validate(mocks.body));
	globals.seconds = (n: number) => n;

	return { mocks };
});

const OWNER = "100000000000000001";
const IMMUNE = "100000000000000002";
const ADMIN = "100000000000000003";
const CHANNEL = "200000000000000001";
const GUILD = { id: "100000000000000009", owner_id: OWNER };

vi.mock("evlog", async (importOriginal) => ({
	...(await importOriginal<typeof import("evlog")>()),
	useLogger: () => ({ set: vi.fn(), error: vi.fn() }),
	withAuditMethods: (log: object) => ({ ...log, audit: mocks.audit }),
}));
vi.mock("#server/utils/shared", () => ({ getGuildParam: () => GUILD.id }));
vi.mock("#server/utils/discord/index", () => ({
	getGuild: async () => GUILD,
	getCurrentMember: async () => mocks.member,
	canManage: async () => {},
}));
vi.mock("#server/utils/experiments", () => ({ assertExperimentsEligible: vi.fn() }));
vi.mock("#server/utils/dashboard-access", () => ({
	assertCanEditDashboardAccess: vi.fn(),
	assertKeepsDashboardAccess: vi.fn(),
}));
vi.mock("#server/utils/honeypot/permissions", () => ({ assertHoneypotIsUsable: vi.fn() }));
vi.mock("#server/utils/verification/roles", () => ({ assertVerificationRolesManageable: vi.fn() }));
vi.mock("#server/utils/verification/settings", () => ({ assertVerificationRolesDiffer: vi.fn() }));
vi.mock("#server/utils/audit/patch-to-changes", () => ({
	compactSettingsChanges: () => ({ v: 2, patch: [] }),
}));

// The write's transaction: its `check` runs first, as it does in the real one,
// against the immune users the table holds at that moment.
const transaction = vi.hoisted(() => ({ execute: vi.fn(), orm: { transaction: true } }));
vi.mock("#server/database/prisma", () => ({
	db: {
		orm: {},
		raw: { sql: () => ({ affectedCount: () => ({ build: () => ({}) }) }) },
	},
}));
vi.mock("#server/database/settings/antinuke/storage", () => ({
	fetchAntiNukeImmuneUsers: async () => mocks.immuneUsers,
}));
vi.mock("#server/database", () => ({
	serializeSettings: () => "{}",
	writeSettingsTransaction: async () => ({
		settings: {},
		write: mocks.write.mockImplementation(() => ({
			submit: mocks.submit.mockImplementation(
				async (
					_extra: unknown,
					check?: (tx: typeof transaction) => Promise<void>,
				): Promise<void> => {
					await check?.(transaction);
				},
			),
		})),
		[Symbol.dispose]: () => {},
	}),
}));

import type { H3Event } from "h3";
import settingsPatchHandler from "#server/api/guilds/[guild]/settings.patch";
import { guildAudit } from "#shared/audit/actions";
import { antiNukeErrors } from "#shared/errors";

const callHandler = settingsPatchHandler as unknown as (event: H3Event) => Promise<unknown>;

function as(userId: string, data: unknown[]) {
	mocks.member = { user: { id: userId, username: "alice" } };
	mocks.body = { data };
}

async function codeOf(promise: Promise<unknown>) {
	const error = (await promise.catch((caught: unknown) => caught)) as { code?: string };
	return error?.code;
}

describe("guilds/settings.patch - the Anti-Nuke", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.immuneUsers = [IMMUNE];
	});

	it("refuses an administrator who is not immune, and audits the denial", async () => {
		as(ADMIN, [["antiNukeEnabled", true]]);

		expect(await codeOf(callHandler({} as H3Event))).toBe(antiNukeErrors.NOT_TRUSTED.code);

		expect(mocks.audit).toHaveBeenCalledWith(
			expect.objectContaining({
				action: guildAudit.SETTINGS_ACCESS_DENIED.action,
				actor: { type: "user", id: ADMIN, displayName: "alice" },
				outcome: "denied",
				target: { type: "guild", id: GUILD.id },
			}),
		);
	});

	it("lets an immune user change the settings of the Anti-Nuke", async () => {
		as(IMMUNE, [
			["antiNukeEnabled", true],
			["antiNukeLogChannel", CHANNEL],
		]);

		await callHandler({} as H3Event);

		expect(mocks.write).toHaveBeenCalledWith({
			antiNukeEnabled: true,
			antiNukeLogChannel: CHANNEL,
		});
		expect(mocks.audit).toHaveBeenCalledTimes(1);
		expect(mocks.audit).toHaveBeenCalledWith(
			expect.objectContaining({ action: guildAudit.SETTINGS_UPDATE.action }),
		);
	});

	it("refuses an immune user who changes the immune lists, and audits the denial", async () => {
		as(IMMUNE, [["antiNukeImmuneUsers", [IMMUNE, ADMIN]]]);

		expect(await codeOf(callHandler({} as H3Event))).toBe(antiNukeErrors.OWNER_ONLY.code);

		expect(mocks.audit).toHaveBeenCalledWith(
			expect.objectContaining({
				action: guildAudit.SETTINGS_ACCESS_DENIED.action,
				outcome: "denied",
			}),
		);
	});

	it("lets the owner change the immune lists", async () => {
		as(OWNER, [["antiNukeImmuneUsers", [IMMUNE, ADMIN]]]);

		await callHandler({} as H3Event);

		expect(mocks.write).toHaveBeenCalledWith({ antiNukeImmuneUsers: [IMMUNE, ADMIN] });
	});

	it("goes by the immune users the table holds when it writes, not by who was immune on the page", async () => {
		as(IMMUNE, [["antiNukeEnabled", false]]);
		// The owner removed this user after they opened the page.
		mocks.immuneUsers = [];

		expect(await codeOf(callHandler({} as H3Event))).toBe(antiNukeErrors.NOT_TRUSTED.code);
	});

	it("asks no one to be immune for a write that touches no key of the Anti-Nuke", async () => {
		as(ADMIN, [["modulesAutomod", false]]);

		await callHandler({} as H3Event);

		expect(mocks.submit).toHaveBeenCalledWith(undefined, undefined);
		expect(mocks.audit).toHaveBeenCalledTimes(1);
		expect(mocks.audit).toHaveBeenCalledWith(
			expect.objectContaining({ action: guildAudit.SETTINGS_UPDATE.action }),
		);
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
vi.mock("nuxt/server", async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	readValidatedBody: (...args: unknown[]) =>
		(Reflect.get(globalThis, "readValidatedBody") as (...args: unknown[]) => unknown)(...args),
}));

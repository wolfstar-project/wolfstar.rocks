import { beforeEach, describe, expect, it, vi } from "vitest";

// vi.hoisted() ensures globals are present before the route module is evaluated.
const { mocks } = vi.hoisted(() => {
	const mocks = {
		body: { data: [] as unknown[] } as unknown,
		audit: vi.fn(),
		assertExperimentsEligible: vi.fn(),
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

const GUILD = { id: "100000000000000009" };
const MEMBER = { user: { id: "user-1", username: "alice" } };

vi.mock("evlog", async (importOriginal) => ({
	...(await importOriginal<typeof import("evlog")>()),
	useLogger: () => ({ set: vi.fn(), error: vi.fn() }),
	withAuditMethods: (log: object) => ({ ...log, audit: mocks.audit }),
}));
vi.mock("#server/utils/shared", () => ({ getGuildParam: () => GUILD.id }));
vi.mock("#server/utils/discord/index", () => ({
	getGuild: async () => GUILD,
	getCurrentMember: async () => MEMBER,
	canManage: async () => {},
}));
vi.mock("#server/utils/experiments", () => ({
	assertExperimentsEligible: mocks.assertExperimentsEligible,
}));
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
vi.mock("#server/database", () => ({
	serializeSettings: () => "{}",
	writeSettingsTransaction: async () => ({
		settings: {},
		write: mocks.write.mockImplementation(() => ({ submit: mocks.submit })),
		[Symbol.dispose]: () => {},
	}),
}));

import type { H3Event } from "h3";
import settingsPatchHandler from "#server/api/guilds/[guild]/settings.patch";
import { guildAudit } from "#shared/audit/actions";

const callHandler = settingsPatchHandler as unknown as (event: H3Event) => Promise<unknown>;

describe("guilds/settings.patch - settings behind an experiment", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.assertExperimentsEligible.mockResolvedValue(undefined);
		mocks.body = { data: [["logsComponentsLayout", true]] };
	});

	it("asks Ring about the change before writing it", async () => {
		await callHandler({} as H3Event);

		expect(mocks.assertExperimentsEligible).toHaveBeenCalledWith(GUILD.id, {
			logsComponentsLayout: true,
		});
		expect(mocks.submit).toHaveBeenCalledOnce();
	});

	it("writes nothing, and audits the denial, for a server that is not in the experiment", async () => {
		const refusal = Object.assign(new Error("not available"), { status: 403 });
		mocks.assertExperimentsEligible.mockRejectedValue(refusal);

		await expect(callHandler({} as H3Event)).rejects.toBe(refusal);

		expect(mocks.write).not.toHaveBeenCalled();
		expect(mocks.audit).toHaveBeenCalledOnce();
		expect(mocks.audit).toHaveBeenCalledWith(
			expect.objectContaining({
				action: guildAudit.SETTINGS_ACCESS_DENIED.action,
				actor: { type: "user", id: "user-1", displayName: "alice" },
				target: { type: "guild", id: GUILD.id },
				outcome: "denied",
				reason: "Setting behind an experiment the server is not in",
			}),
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

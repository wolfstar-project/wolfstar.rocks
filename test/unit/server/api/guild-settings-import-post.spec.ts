import type { ConfigurationNotice } from "#shared/utils/settings-transfer";
import { beforeEach, describe, expect, it, vi } from "vitest";

// vi.hoisted() ensures globals are present before the route module is evaluated.
const { mocks } = vi.hoisted(() => {
	const mocks = {
		body: {} as unknown,
		notices: [] as unknown[],
		settings: [] as { name: string; key: string; value: unknown }[],
		eligible: [] as string[],
		applyConfigurationImport: vi.fn(),
	};

	const globals = globalThis as Record<string, unknown>;
	globals.defineWrappedResponseHandler = (fn: unknown) => fn;
	globals.readValidatedBody = (_event: unknown, validate: (value: unknown) => unknown) =>
		Promise.resolve(validate(mocks.body));
	globals.seconds = (n: number) => n;
	globals.minutes = (n: number) => n;

	return { mocks };
});

vi.mock("#server/utils/automod/route", () => ({
	authorizeAutoModerationManager: vi.fn(),
}));
vi.mock("#server/utils/guilds/manager", () => ({
	useManagedGuild: () => ({
		guild: { id: "100000000000000009" },
		member: { user: { id: "user-1", username: "alice" } },
	}),
}));
vi.mock("#server/utils/automod/rules", () => ({
	readAutoModerationRules: vi.fn().mockResolvedValue([]),
}));
vi.mock("#server/database", () => ({ readSettings: vi.fn().mockResolvedValue({}) }));
vi.mock("#server/utils/settings-transfer/parse", () => ({
	parseConfigurationFile: () => ({
		ok: true,
		value: { notices: mocks.notices, settings: mocks.settings, unsupported: [] },
	}),
}));
vi.mock("#server/utils/experiments", () => ({
	eligibleSettings: async () => mocks.eligible,
}));
vi.mock("#server/utils/settings-transfer/apply", () => ({
	applyConfigurationImport: mocks.applyConfigurationImport,
	ConfigurationImportStaleError: class extends Error {},
}));
vi.mock("#server/utils/settings-transfer/plan", () => ({
	planConfigurationImport: vi.fn(),
	summarizeConfigurationPlan: vi.fn().mockReturnValue({ isEmpty: true }),
}));
vi.mock("evlog", async (importOriginal) => ({
	...(await importOriginal<typeof import("evlog")>()),
	useLogger: vi.fn().mockReturnValue({ set: vi.fn(), error: vi.fn() }),
	withAuditMethods: (log: object) => ({ ...log, audit: vi.fn() }),
}));

import type { H3Event } from "h3";
import postHandler from "#server/api/guilds/[guild]/settings/import.post";
import { getNoticesDigest } from "#shared/utils/settings-transfer";

const callHandler = postHandler as unknown as (event: H3Event) => Promise<unknown>;

const leftOut: ConfigurationNotice = {
	kind: "ruleFailed",
	path: "settings.selfmod.links",
	rule: "Links",
	reason: "The server already has 25 rules, which is the most it can have.",
};

describe("POST /api/guilds/:guild/settings/import", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.notices = [];
		mocks.settings = [];
		mocks.eligible = [];
		mocks.applyConfigurationImport.mockResolvedValue({
			plan: { isEmpty: true },
			audit: { before: {}, after: {} },
			settings: {},
			rules: [],
		});
	});

	it("refuses as the server having changed an import that leaves out more than the preview showed", async () => {
		// The preview added the Links filter; read again, the server is full by now.
		mocks.notices = [leftOut];
		mocks.body = { text: "{}", apply: true, noticesDigest: getNoticesDigest([]) };

		await expect(callHandler({} as H3Event)).rejects.toMatchObject({ status: 409 });
		expect(mocks.applyConfigurationImport).not.toHaveBeenCalled();
	});

	it("takes the digest of a preview that left out a great many things", async () => {
		mocks.notices = Array.from({ length: 600 }, (_, index) => ({
			...leftOut,
			rule: `Rule ${index}`,
		}));
		mocks.body = {
			text: "{}",
			apply: true,
			noticesDigest: getNoticesDigest(mocks.notices as ConfigurationNotice[]),
		};

		await callHandler({} as H3Event);

		expect(mocks.applyConfigurationImport).toHaveBeenCalledOnce();
	});

	describe("a setting behind an experiment", () => {
		const turnedOn = {
			name: "logs.components-layout",
			key: "logsComponentsLayout",
			value: true,
		};
		const other = { name: "logs.webhooks", key: "logsWebhooks", value: true };

		function appliedSettings() {
			const [, parsed] = mocks.applyConfigurationImport.mock.calls[0] ?? [];
			return (parsed as { settings: unknown[] }).settings;
		}

		beforeEach(() => {
			mocks.body = { text: "{}", apply: true };
			mocks.settings = [turnedOn, other];
		});

		it("is left out of a file read on a server that is not in the experiment", async () => {
			await callHandler({} as H3Event);

			expect(appliedSettings()).toStrictEqual([other]);
		});

		it("is named with the settings left out, so the preview shows it", async () => {
			await callHandler({} as H3Event);

			const [, parsed] = mocks.applyConfigurationImport.mock.calls[0] ?? [];
			expect((parsed as { unsupported: string[] }).unsupported).toStrictEqual([
				"logs.components-layout",
			]);
		});

		it("is kept for a server in the experiment", async () => {
			mocks.eligible = ["logsComponentsLayout"];

			await callHandler({} as H3Event);

			expect(appliedSettings()).toStrictEqual([turnedOn, other]);
		});

		it("is kept when the file turns it off", async () => {
			const turnedOff = { ...turnedOn, value: false };
			mocks.settings = [turnedOff];

			await callHandler({} as H3Event);

			expect(appliedSettings()).toStrictEqual([turnedOff]);
		});
	});

	it("applies what the preview showed, its notices included", async () => {
		mocks.notices = [leftOut];
		mocks.body = { text: "{}", apply: true, noticesDigest: getNoticesDigest([leftOut]) };

		await callHandler({} as H3Event);

		expect(mocks.applyConfigurationImport).toHaveBeenCalledOnce();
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

import type { H3Event } from "h3";
import { DiscordAPIError } from "@discordjs/rest";
import { GuildMemberFlags } from "discord-api-types/v10";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("#server/database/prisma", () => ({ db: { orm: { root: true } } }));

const mocks = vi.hoisted(() => ({
	settings: {} as Record<string, unknown>,
	runtimeConfig: { public: { turnstileSiteKey: "site-key" }, turnstileSecretKey: "secret" },
	readFreshSettings: vi.fn(),
	fetchLatestVerificationMember: vi.fn(),
	submitVerificationRequest: vi.fn(),
	fetchVerificationRuleRow: vi.fn(),
	isOnJoinGuardSharedBanList: vi.fn(),
	readStages: vi.fn(),
	getCurrentToken: vi.fn(),
	getCurrentUser: vi.fn(),
	getGuild: vi.fn(),
	readTokenScopes: vi.fn(),
	verifyTurnstileToken: vi.fn(),
	refreshSessionTokens: vi.fn(),
	userApi: { getCurrent: vi.fn(), getConnections: vi.fn() },
	botApi: { getMember: vi.fn() },
}));

vi.mock("#server/database/settings/functions", () => ({
	// Fresh, not cached: another instance or the bot may have changed the checks
	readFreshSettings: mocks.readFreshSettings,
}));
vi.mock("#server/database/settings/verification/members", () => ({
	fetchLatestVerificationMember: mocks.fetchLatestVerificationMember,
}));
vi.mock("#server/database/settings/verification/requests", () => ({
	submitVerificationRequest: mocks.submitVerificationRequest,
}));
vi.mock("#server/database/settings/verification/rules", () => ({
	fetchVerificationRuleRow: mocks.fetchVerificationRuleRow,
}));
vi.mock("#server/database/settings/verification/shared-bans", () => ({
	isOnJoinGuardSharedBanList: mocks.isOnJoinGuardSharedBanList,
}));
vi.mock("#server/utils/discord", () => ({
	getCurrentToken: mocks.getCurrentToken,
	getCurrentUser: mocks.getCurrentUser,
	getGuild: mocks.getGuild,
}));
vi.mock("#server/utils/discord/oauth", () => ({
	isDiscordUnauthorized: (error: { status?: number }) => error?.status === 401,
}));
vi.mock("#server/utils/discord/token-scopes", () => ({ readTokenScopes: mocks.readTokenScopes }));
vi.mock("#server/utils/verification/turnstile", () => ({
	verifyTurnstileToken: mocks.verifyTurnstileToken,
}));
vi.mock("#server/utils/oauth-tokens", () => ({ refreshSessionTokens: mocks.refreshSessionTokens }));
vi.mock("#server/database/settings/verification/store", () => ({
	verificationStageStore: { read: mocks.readStages },
}));
vi.mock("nuxt/server", async (importOriginal) => ({
	...(await importOriginal<typeof import("nuxt/server")>()),
	useRuntimeConfig: () => mocks.runtimeConfig,
}));
vi.mock("#server/utils/shared", () => ({
	// With a REST client the API is the member's own; without one, the bot's.
	useApi: (rest?: unknown) =>
		rest === undefined ? { guilds: mocks.botApi } : { users: mocks.userApi },
}));

import {
	countLinkedAccounts,
	VerificationVerifyError,
	readVerificationVerifyGuestPage,
	readVerificationVerifyPage,
	submitVerificationStage,
	throwVerificationVerifyError,
} from "#server/utils/verification/verify";

const GUILD = "100000000000000000";
const MEMBER = "300000000000000001";
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 5);
const event = {} as H3Event;

const TRUST = {
	answers: [],
	audience: "Flagged",
	challenge: "Trust",
	createdAt: 0,
	enabled: true,
	failureAction: "None",
	failureTimeout: null,
	id: "4",
	maxAttempts: 3,
	name: "Trust check",
	position: 0,
	question: null,
	roleId: null,
	timeLimit: 0,
	trigger: "Join",
} as const;
const BODY = { memberRowId: "9", stageId: "4", turnstileToken: "token" };

function waitingRow(overrides: Record<string, unknown> = {}) {
	return {
		id: "9",
		userId: MEMBER,
		flagged: true,
		ruleId: "2",
		stageId: "4",
		stageStartedAt: NOW - DAY,
		attempts: 0,
		passedStages: [],
		status: "Waiting",
		accountCreatedAt: NOW - 30 * DAY,
		createdAt: NOW - DAY,
		...overrides,
	};
}

function stages(...overrides: Array<Record<string, unknown>>) {
	mocks.readStages.mockResolvedValue({
		stages: overrides.map((stage) => Object.assign({}, TRUST, stage)),
	});
}

/** The step of a page that has the member wait. */
async function readStep() {
	const page = await readVerificationVerifyPage(event, GUILD, NOW);
	if (page.state !== "waiting") {
		throw new Error(`expected a member who waits, got ${page.state}`);
	}
	return page.step;
}

/** The trust check of a page that has the member wait on it. */
async function readTrustStep() {
	const step = await readStep();
	if (step.kind !== "trust") {
		throw new Error(`expected the trust check, got ${step.kind}`);
	}
	return step;
}

async function failure(promise: Promise<unknown>) {
	try {
		await promise;
	} catch (error) {
		return error as VerificationVerifyError;
	}
	throw new Error("expected the call to fail");
}

beforeEach(() => {
	vi.clearAllMocks();
	mocks.runtimeConfig.public.turnstileSiteKey = "site-key";
	mocks.runtimeConfig.turnstileSecretKey = "secret";
	mocks.settings = {
		verificationEnabled: true,
		verificationCaptcha: true,
		verificationConnections: true,
		verificationSharedBans: true,
		verificationMinimumTrust: 2,
	};
	mocks.readFreshSettings.mockImplementation(() => mocks.settings);
	mocks.getGuild.mockResolvedValue({ id: GUILD, name: "Wolves", icon: null });
	mocks.getCurrentToken.mockResolvedValue({ access_token: "member-token" });
	mocks.userApi.getCurrent.mockResolvedValue({
		id: MEMBER,
		username: "member",
		avatar: "abc",
		public_flags: 0,
	});
	mocks.readTokenScopes.mockResolvedValue(["identify", "connections"]);
	mocks.userApi.getConnections.mockResolvedValue([{ verified: true }, { verified: false }]);
	mocks.fetchLatestVerificationMember.mockResolvedValue(waitingRow());
	stages({});
	mocks.botApi.getMember.mockResolvedValue({
		flags: 0,
		joined_at: new Date(NOW - DAY).toISOString(),
	});
	mocks.fetchVerificationRuleRow.mockResolvedValue({ accountAgeMax: 7 * 86_400 });
	mocks.isOnJoinGuardSharedBanList.mockResolvedValue(false);
	mocks.verifyTurnstileToken.mockResolvedValue({ ok: true });
	mocks.submitVerificationRequest.mockResolvedValue("77");
});

describe("readVerificationVerifyPage", () => {
	it("measures the trust of a member who waits, with what the guild checks", async () => {
		const page = await readVerificationVerifyPage(event, GUILD, NOW);

		expect(page).toStrictEqual({
			signedIn: true,
			guild: { id: GUILD, name: "Wolves", iconUrl: null },
			state: "waiting",
			checks: { captcha: true, connections: true, sharedBans: true },
			step: {
				kind: "trust",
				memberRowId: "9",
				stageId: "4",
				stageName: "Trust check",
				expiresAt: null,
				captcha: true,
				captchaSiteKey: "site-key",
				minimumTrust: 2,
				trust: { level: 2, linkedAccounts: 1, missing: [] },
				needsConnections: false,
			},
		});
		expect(mocks.fetchVerificationRuleRow).toHaveBeenCalledWith({ root: true }, GUILD, "2");
		expect(mocks.fetchLatestVerificationMember).toHaveBeenCalledWith(
			{ root: true },
			GUILD,
			MEMBER,
		);
	});

	it("asks for connections when the sign-in did not grant them, and counts none", async () => {
		mocks.readTokenScopes.mockResolvedValue(["identify"]);

		const step = await readTrustStep();

		expect(step.needsConnections).toBe(true);
		expect(step.trust).toStrictEqual({
			level: 1,
			linkedAccounts: 0,
			missing: ["linkedAccount"],
		});
		expect(mocks.userApi.getConnections).not.toHaveBeenCalled();
	});

	it("asks to sign in again when Discord does not give the connections", async () => {
		mocks.userApi.getConnections.mockRejectedValue(new Error("Discord is down"));

		const step = await readTrustStep();

		// Not a member with no linked account: there is a way to try again.
		expect(step.needsConnections).toBe(true);
	});

	it("reads no connections, and asks for none, when the guild does not read them", async () => {
		mocks.settings.verificationConnections = false;

		const step = await readTrustStep();

		expect(step.needsConnections).toBe(false);
		expect(step.trust.level).toBe(2);
		expect(mocks.readTokenScopes).not.toHaveBeenCalled();
	});

	it("gives no site key when the guild asks for no captcha, or the site has none", async () => {
		mocks.settings.verificationCaptcha = false;
		expect((await readTrustStep()).captchaSiteKey).toBeNull();

		mocks.settings.verificationCaptcha = true;
		mocks.runtimeConfig.public.turnstileSiteKey = "";
		expect((await readTrustStep()).captchaSiteKey).toBeNull();
	});

	it("is unavailable when the bot is not there, or the module is off and nobody waits", async () => {
		mocks.settings.verificationEnabled = false;
		mocks.fetchLatestVerificationMember.mockResolvedValueOnce(
			waitingRow({ status: "Verified" }),
		);
		expect((await readVerificationVerifyPage(event, GUILD, NOW)).state).toBe("unavailable");

		mocks.fetchLatestVerificationMember.mockClear();
		mocks.getGuild.mockResolvedValue(null);
		mocks.getCurrentUser.mockResolvedValue({
			guilds: [{ id: GUILD, name: "Wolves (member's list)", icon: null }],
		});
		expect(await readVerificationVerifyPage(event, GUILD, NOW)).toMatchObject({
			guild: { name: "Wolves (member's list)" },
			state: "unavailable",
		});
		expect(mocks.fetchLatestVerificationMember).not.toHaveBeenCalled();
	});

	it("lets a member who waits go on while the module is off, with no time limit", async () => {
		mocks.settings.verificationEnabled = false;
		stages({ timeLimit: 600 });

		expect((await readTrustStep()).expiresAt).toBeNull();
	});

	it("serves a captcha stage, with when its time runs out", async () => {
		stages({
			audience: "Everyone",
			challenge: "Captcha",
			name: "Captcha",
			timeLimit: 2 * 86_400,
		});

		expect(await readStep()).toStrictEqual({
			kind: "captcha",
			memberRowId: "9",
			stageId: "4",
			stageName: "Captcha",
			expiresAt: NOW + DAY,
			captchaSiteKey: "site-key",
		});
		expect(mocks.userApi.getConnections).not.toHaveBeenCalled();
	});

	it("sends a member to Discord for a stage it does not serve", async () => {
		stages({ challenge: "Emoji", name: "Pick one" });
		expect(await readStep()).toStrictEqual({ kind: "discord", stageName: "Pick one" });

		// The stage of the row is gone: the button of the server moves them on.
		stages({ id: "5", name: "Next" });
		expect(await readStep()).toStrictEqual({ kind: "discord", stageName: "Next" });
	});

	it("waits for Discord's onboarding before a stage that starts after it", async () => {
		stages({ trigger: "NativeOnboarding" });
		expect(await readStep()).toStrictEqual({
			kind: "nativeOnboarding",
			stageName: "Trust check",
		});

		mocks.botApi.getMember.mockResolvedValue({
			flags: GuildMemberFlags.CompletedOnboarding,
			joined_at: new Date(NOW - DAY).toISOString(),
		});
		expect((await readStep()).kind).toBe("trust");
	});

	it("goes by the row when Discord cannot say whether its onboarding is completed", async () => {
		stages({ trigger: "NativeOnboarding" });
		mocks.botApi.getMember.mockRejectedValue(new Error("Discord is down"));
		expect((await readStep()).kind).toBe("trust");

		mocks.fetchLatestVerificationMember.mockResolvedValue(waitingRow({ stageStartedAt: null }));
		expect((await readStep()).kind).toBe("nativeOnboarding");
	});

	it("tells a member with no time or no attempt left that they failed", async () => {
		stages({ timeLimit: 600 });
		expect((await readVerificationVerifyPage(event, GUILD, NOW)).state).toBe("failed");

		stages({});
		mocks.fetchLatestVerificationMember.mockResolvedValue(waitingRow({ attempts: 3 }));
		expect((await readVerificationVerifyPage(event, GUILD, NOW)).state).toBe("failed");
	});

	it("refuses a guild neither the bot nor the member is in", async () => {
		mocks.getGuild.mockResolvedValue(null);
		mocks.getCurrentUser.mockResolvedValue({ guilds: [] });

		expect(await failure(readVerificationVerifyPage(event, GUILD, NOW))).toMatchObject({
			code: "unknownGuild",
		});
	});

	it("tells a member with nothing to pass, and one whose row is closed", async () => {
		mocks.fetchLatestVerificationMember.mockResolvedValueOnce(null);
		expect((await readVerificationVerifyPage(event, GUILD, NOW)).state).toBe("notStopped");

		// A kicked member is no member anymore:
		mocks.fetchLatestVerificationMember.mockResolvedValueOnce(waitingRow({ status: "Kicked" }));
		mocks.botApi.getMember.mockRejectedValueOnce(
			new DiscordAPIError(
				{ code: 10_007, message: "Unknown Member" },
				10_007,
				404,
				"GET",
				"",
				{},
			),
		);
		expect((await readVerificationVerifyPage(event, GUILD, NOW)).state).toBe("kicked");

		mocks.fetchLatestVerificationMember.mockResolvedValueOnce(
			waitingRow({ status: "Verified" }),
		);
		expect((await readVerificationVerifyPage(event, GUILD, NOW)).state).toBe("verified");
	});

	it("reads a row of an earlier stay as not stopped", async () => {
		mocks.fetchLatestVerificationMember.mockResolvedValue(waitingRow({ status: "Left" }));
		mocks.botApi.getMember.mockResolvedValue({
			flags: 0,
			joined_at: new Date(NOW).toISOString(),
		});

		expect((await readVerificationVerifyPage(event, GUILD, NOW)).state).toBe("notStopped");
	});

	it("reads the account again with a refreshed token when Discord refuses the first", async () => {
		mocks.userApi.getCurrent.mockRejectedValueOnce({ status: 401 });
		mocks.refreshSessionTokens.mockResolvedValue({ access_token: "fresh-token" });

		expect((await readVerificationVerifyPage(event, GUILD, NOW)).state).toBe("waiting");
		expect(mocks.refreshSessionTokens).toHaveBeenCalledWith(event, { force: true });
		expect(mocks.readTokenScopes).toHaveBeenCalledWith("fresh-token");
	});
});

describe("readVerificationVerifyGuestPage", () => {
	it("answers only the guild and what its page checks, reading no member", async () => {
		expect(await readVerificationVerifyGuestPage(GUILD)).toStrictEqual({
			signedIn: false,
			guild: { id: GUILD, name: "Wolves", iconUrl: null },
			checks: { captcha: true, connections: true, sharedBans: true },
		});
		expect(mocks.getCurrentToken).not.toHaveBeenCalled();
		expect(mocks.fetchLatestVerificationMember).not.toHaveBeenCalled();
	});

	it("refuses a guild the bot is not in", async () => {
		mocks.getGuild.mockResolvedValue(null);

		expect(await failure(readVerificationVerifyGuestPage(GUILD))).toMatchObject({
			code: "unknownGuild",
		});
		expect(mocks.getCurrentUser).not.toHaveBeenCalled();
	});
});

describe("submitVerificationStage", () => {
	it("checks the captcha and writes a request with the trust measured again", async () => {
		const result = await submitVerificationStage(event, GUILD, BODY, NOW);

		expect(result).toStrictEqual({ requestId: "77", trust: 2 });
		expect(mocks.verifyTurnstileToken).toHaveBeenCalledWith("secret", "token");
		expect(mocks.submitVerificationRequest).toHaveBeenCalledWith({
			kind: "Trust",
			guildId: GUILD,
			userId: MEMBER,
			memberRowId: "9",
			stageId: "4",
			trust: 2,
			linkedAccounts: 1,
		});
	});

	it("asks no captcha of a guild that does not ask for one", async () => {
		mocks.settings.verificationCaptcha = false;
		mocks.runtimeConfig.turnstileSecretKey = "";

		await submitVerificationStage(event, GUILD, { memberRowId: "9", stageId: "4" }, NOW);

		expect(mocks.verifyTurnstileToken).not.toHaveBeenCalled();
		expect(mocks.submitVerificationRequest).toHaveBeenCalledOnce();
	});

	it("writes a captcha request for a captcha stage, measuring no trust", async () => {
		stages({ challenge: "Captcha" });
		mocks.isOnJoinGuardSharedBanList.mockResolvedValue(true);

		const result = await submitVerificationStage(event, GUILD, BODY, NOW);

		expect(result).toStrictEqual({ requestId: "77", trust: null });
		expect(mocks.submitVerificationRequest).toHaveBeenCalledWith({
			kind: "Captcha",
			guildId: GUILD,
			userId: MEMBER,
			memberRowId: "9",
			stageId: "4",
		});
	});

	it("refuses a stage or a row the member moved on from", async () => {
		for (const body of [
			{ ...BODY, stageId: "5" },
			{ ...BODY, memberRowId: "10" },
		]) {
			expect(await failure(submitVerificationStage(event, GUILD, body, NOW))).toMatchObject({
				code: "notWaiting",
			});
		}
		expect(mocks.submitVerificationRequest).not.toHaveBeenCalled();
	});

	it.each([
		[
			"the module is off and the member does not wait",
			() => {
				mocks.settings.verificationEnabled = false;
				mocks.fetchLatestVerificationMember.mockResolvedValue(null);
			},
			"unavailable",
		],
		[
			"the member does not wait",
			() =>
				mocks.fetchLatestVerificationMember.mockResolvedValue(
					waitingRow({ status: "Verified" }),
				),
			"notWaiting",
		],
		[
			"the member has nothing to pass",
			() => mocks.fetchLatestVerificationMember.mockResolvedValue(null),
			"notWaiting",
		],
		[
			"the account is on the shared ban list",
			() => mocks.isOnJoinGuardSharedBanList.mockResolvedValue(true),
			"sharedBan",
		],
		[
			"the site has no Turnstile secret",
			() => (mocks.runtimeConfig.turnstileSecretKey = ""),
			"captchaUnavailable",
		],
		[
			"Cloudflare cannot be asked",
			() =>
				mocks.verifyTurnstileToken.mockResolvedValue({
					ok: false,
					reason: "unreachable",
					errorCodes: [],
				}),
			"captchaUnavailable",
		],
		[
			"the token is refused",
			() =>
				mocks.verifyTurnstileToken.mockResolvedValue({
					ok: false,
					reason: "refused",
					errorCodes: ["invalid-input-response"],
				}),
			"captcha",
		],
	])("refuses when %s, and writes nothing", async (_name, arrange, code) => {
		arrange();

		expect(await failure(submitVerificationStage(event, GUILD, BODY, NOW))).toMatchObject({
			code,
		});
		expect(mocks.submitVerificationRequest).not.toHaveBeenCalled();
	});

	it("refuses a trust below the minimum with the gaps, before spending the captcha", async () => {
		mocks.userApi.getConnections.mockResolvedValue([]);

		const error = await failure(submitVerificationStage(event, GUILD, BODY, NOW));

		expect(error).toMatchObject({
			code: "trust",
			details: { level: 1, missing: ["linkedAccount"] },
		});
		expect(mocks.verifyTurnstileToken).not.toHaveBeenCalled();
	});
});

describe("throwVerificationVerifyError", () => {
	it.each([
		["unknownGuild", 404],
		["unavailable", 409],
		["notWaiting", 409],
		["captcha", 403],
		["captchaUnavailable", 503],
		["sharedBan", 403],
		["trust", 403],
	] as const)("answers %s with %i and its code", (code, status) => {
		const details = code === "trust" ? { level: 0 as const, missing: ["avatar" as const] } : {};

		expect(() =>
			throwVerificationVerifyError(new VerificationVerifyError(code, details)),
		).toThrow(expect.objectContaining({ statusCode: status, data: { code, ...details } }));
	});

	it("lets another error through", () => {
		const error = new Error("boom");
		expect(() => throwVerificationVerifyError(error)).toThrow(error);
	});
});

describe("countLinkedAccounts", () => {
	it("counts the verified accounts that are not revoked", () => {
		expect(
			countLinkedAccounts([
				{ verified: true },
				{ verified: true, revoked: true },
				{ verified: false },
			] as never),
		).toBe(1);
	});
});

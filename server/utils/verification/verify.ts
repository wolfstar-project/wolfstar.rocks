import type { ReadonlyGuildData } from "#server/database/settings/types";
import type {
	VerificationTrust,
	VerificationTrustGap,
	VerificationVerifyBody,
	VerificationVerifyGuestPage,
	VerificationVerifyPage,
	VerificationVerifyState,
	VerificationVerifyStep,
} from "#shared/utils/verification";
import type { VerificationStage } from "#shared/utils/verification-stages";
import type { APIConnection, APIUser, Snowflake } from "discord-api-types/v10";
import type { H3Event } from "nitro/h3";
import { db } from "#server/database/prisma";
import { readFreshSettings } from "#server/database/settings/functions";
import {
	fetchLatestVerificationMember,
	type VerificationMemberRecord,
} from "#server/database/settings/verification/members";
import { submitVerificationRequest } from "#server/database/settings/verification/requests";
import { fetchVerificationRuleRow } from "#server/database/settings/verification/rules";
import { isOnJoinGuardSharedBanList } from "#server/database/settings/verification/shared-bans";
import { verificationStageStore } from "#server/database/settings/verification/store";
import { getCurrentToken, getCurrentUser, getGuild } from "#server/utils/discord";
import { isDiscordUnauthorized } from "#server/utils/discord/oauth";
import { readTokenScopes } from "#server/utils/discord/token-scopes";
import { errors } from "#server/utils/errors";
import { refreshSessionTokens } from "#server/utils/oauth-tokens";
import { useApi } from "#server/utils/shared";
import {
	canStartStage,
	getCurrentStage,
	getStageDeadline,
	hasFailedStage,
	isOfCurrentStay,
} from "#server/utils/verification/flow";
import {
	measureVerificationTrust,
	type VerificationTrustResult,
} from "#server/utils/verification/trust";
import { verifyTurnstileToken } from "#server/utils/verification/turnstile";
import { guildIconURL } from "#shared/utils/discord";
import {
	VerificationConnectionsScope,
	VerificationMinimumTrustLevels,
} from "#shared/utils/verification";
import { DiscordAPIError, REST } from "@discordjs/rest";
import { DiscordSnowflake } from "@sapphire/snowflake";
import { GuildMemberFlags, RESTJSONErrorCodes } from "discord-api-types/v10";
import { createError as createH3Error, useRuntimeConfig } from "nuxt/server";

/** Why the verification page refuses to let a member pass, to answer with. */
export type VerificationVerifyErrorCode =
	/** The bot is not in the guild, and the member is not in it either. */
	| "unknownGuild"
	/** The verification is off and the member does not wait, or the bot is not in the guild. */
	| "unavailable"
	/** The member does not wait at the stage the page showed. */
	| "notWaiting"
	/** The guild asks for a captcha and the token is missing or refused. */
	| "captcha"
	/** The guild asks for a captcha the site cannot check now: no Turnstile secret, or Cloudflare unreachable. */
	| "captchaUnavailable"
	/** The account is on the shared ban list, which the guild checks. */
	| "sharedBan"
	/** The trust is below the guild's minimum; the body names the gaps. */
	| "trust";

const VERIFY_ERROR_RESPONSES = {
	unknownGuild: [404, "Server not found"],
	unavailable: [409, "The verification of this server is off"],
	notWaiting: [409, "You do not wait at this stage"],
	captcha: [403, "The captcha was not passed"],
	captchaUnavailable: [503, "The captcha cannot be checked now"],
	sharedBan: [403, "The account is on the shared ban list"],
	trust: [403, "The account is not trusted enough"],
} as const satisfies Record<VerificationVerifyErrorCode, readonly [number, string]>;

export class VerificationVerifyError extends Error {
	public constructor(
		public readonly code: VerificationVerifyErrorCode,
		public readonly details: {
			level?: VerificationTrust;
			missing?: VerificationTrustGap[];
		} = {},
	) {
		super(`Verification page error: ${code}`);
	}
}

/**
 * Answers a request with why the page refused: the status of the code, and
 * `{ code }` (with `level` and `missing` for `trust`) in the body. Anything
 * that is not a {@linkcode VerificationVerifyError} is thrown again as it is.
 */
export function throwVerificationVerifyError(error: unknown): never {
	if (!(error instanceof VerificationVerifyError)) throw error;

	const [statusCode, statusMessage] = VERIFY_ERROR_RESPONSES[error.code];
	throw createH3Error({
		statusCode,
		statusMessage,
		message: statusMessage,
		data: { code: error.code, ...error.details },
	});
}

/** The account of the member who opens the page, as Discord has it now, and the token that read it. */
interface VerifyAccount {
	user: APIUser;
	accessToken: string;
}

function userApi(accessToken: string) {
	return useApi(new REST({ authPrefix: "Bearer" }).setToken(accessToken));
}

/**
 * Reads the member's account fresh, not from the hour-long cache of
 * `getCurrentUser()`: an avatar set a minute ago must count. A refused token
 * is refreshed once, as the other reads with the member's token do.
 */
async function readVerifyAccount(event: H3Event): Promise<VerifyAccount> {
	const tokens = await getCurrentToken(event);
	try {
		return {
			user: await userApi(tokens.access_token).users.getCurrent(),
			accessToken: tokens.access_token,
		};
	} catch (error) {
		if (!isDiscordUnauthorized(error)) throw error;
	}

	const refreshed = await refreshSessionTokens(event, { force: true });
	if (!refreshed?.access_token || refreshed.access_token === tokens.access_token) {
		throw errors.unauthorized();
	}
	try {
		return {
			user: await userApi(refreshed.access_token).users.getCurrent(),
			accessToken: refreshed.access_token,
		};
	} catch (error) {
		if (isDiscordUnauthorized(error)) throw errors.unauthorized();
		throw error;
	}
}

/** The verified linked accounts that still are, the count the bot is handed. */
export function countLinkedAccounts(connections: readonly APIConnection[]): number {
	return connections.filter((connection) => connection.verified && !connection.revoked).length;
}

/**
 * Whether the member's sign-in granted `connections`, and how many verified
 * accounts they linked to Discord. Nothing of the connections is kept but the
 * count; a list Discord does not give reads as not granted.
 */
async function readLinkedAccounts(
	accessToken: string,
): Promise<{ granted: boolean; count: number }> {
	const scopes = await readTokenScopes(accessToken);
	if (!scopes.includes(VerificationConnectionsScope)) return { granted: false, count: 0 };

	try {
		return {
			granted: true,
			count: countLinkedAccounts(await userApi(accessToken).users.getConnections()),
		};
	} catch {
		// Not "granted with no links": the member would be refused for a missing
		// linked account with nothing to fix. Not granted asks them to sign in again.
		return { granted: false, count: 0 };
	}
}

/**
 * The guild the page is about, as the bot sees it, or as the member's own
 * guild list has it when the bot is not there.
 */
async function readVerifyGuild(
	event: H3Event,
	guildId: Snowflake,
): Promise<{ guild: VerificationVerifyPage["guild"]; botPresent: boolean }> {
	const bot = await getGuild(guildId).catch(() => null);
	const found =
		bot ??
		(await getCurrentUser(event)
			.then(({ guilds }) => guilds.find((entry) => entry.id === guildId))
			.catch(() => undefined));
	if (!found) throw new VerificationVerifyError("unknownGuild");

	return { guild: toVerifyGuild(found), botPresent: Boolean(bot) };
}

function toVerifyGuild(guild: {
	id: Snowflake;
	name: string;
	icon: string | null;
}): VerificationVerifyPage["guild"] {
	return {
		id: guild.id,
		name: guild.name,
		iconUrl: guildIconURL({ id: guild.id, icon: guild.icon, acronym: "" }),
	};
}

function checksOf(settings: ReadonlyGuildData): VerificationVerifyPage["checks"] {
	return {
		captcha: settings.verificationCaptcha,
		connections: settings.verificationConnections,
		sharedBans: settings.verificationSharedBans,
	};
}

/**
 * What the verification page of a guild shows a visitor who is not signed in:
 * the guild as the bot sees it, and what its page checks, so the sign-in can
 * ask for `connections` at once. Nothing of any member is read.
 *
 * @throws {@linkcode VerificationVerifyError} `unknownGuild` when the bot is not in the guild.
 */
export async function readVerificationVerifyGuestPage(
	guildId: Snowflake,
): Promise<VerificationVerifyGuestPage> {
	const guild = await getGuild(guildId).catch(() => null);
	if (!guild) throw new VerificationVerifyError("unknownGuild");

	return {
		signedIn: false,
		guild: toVerifyGuild(guild),
		checks: checksOf(await readFreshSettings(guildId)),
	};
}

function minimumTrustOf(settings: ReadonlyGuildData): VerificationTrust {
	const value = settings.verificationMinimumTrust;
	return (VerificationMinimumTrustLevels as readonly number[]).includes(value)
		? (value as VerificationTrust)
		: 1;
}

const RESOLVED_STATES = {
	Verified: "verified",
	Failed: "failed",
	Kicked: "kicked",
	Banned: "banned",
	Left: "left",
} as const satisfies Record<
	Exclude<VerificationMemberRecord["status"], "Waiting">,
	VerificationVerifyState
>;

/** What Discord says of the member in the guild, read fresh. */
type VerifyMembership =
	| { kind: "member"; joinedAt: number | null; completedNativeOnboarding: boolean }
	| { kind: "gone" }
	/** Discord could not say: the row is taken as it is. */
	| { kind: "unknown" };

async function readMembership(guildId: Snowflake, userId: Snowflake): Promise<VerifyMembership> {
	try {
		const member = await useApi().guilds.getMember(guildId, userId);
		const joinedAt = Date.parse(member.joined_at ?? "");
		return {
			kind: "member",
			joinedAt: Number.isFinite(joinedAt) ? joinedAt : null,
			completedNativeOnboarding: (member.flags & GuildMemberFlags.CompletedOnboarding) !== 0,
		};
	} catch (error) {
		const isGone =
			error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMember;
		return { kind: isGone ? "gone" : "unknown" };
	}
}

/** Where a member stands: what the page says, and for who waits, the stage that is next. */
type VerifyStanding =
	| { state: Exclude<VerificationVerifyState, "waiting"> }
	| {
			state: "waiting";
			row: VerificationMemberRecord;
			/** `null` when the stage they wait on is gone: the button of the server moves them on. */
			stage: VerificationStage | null;
			/** Whether the page can pass the stage now, or who waits has something to do in Discord. */
			next: "page" | "nativeOnboarding" | "discord";
	  };

function resolveWaiting(input: {
	enabled: boolean;
	membership: VerifyMembership;
	now: number;
	row: VerificationMemberRecord;
	stages: readonly VerificationStage[];
}): VerifyStanding {
	const { enabled, membership, now, row, stages } = input;
	const stage = getCurrentStage(stages, row);
	// The bot moves the row to the stage that took the place of its own when the
	// member presses the button; until then it passes no other stage.
	if (stage === null || stage.id !== row.stageId) {
		return { state: "waiting", row, stage, next: "discord" };
	}
	// While the module is off no time runs out, for the bot either.
	if (enabled && hasFailedStage(stage, row, now)) return { state: "failed" };

	// The bot starts such a stage once the onboarding is completed, so one that
	// started says so when Discord cannot.
	const completed =
		membership.kind === "member"
			? membership.completedNativeOnboarding
			: row.stageStartedAt !== null;
	if (!canStartStage(stage, completed)) {
		return { state: "waiting", row, stage, next: "nativeOnboarding" };
	}
	const onPage = stage.challenge === "Trust" || stage.challenge === "Captcha";
	return { state: "waiting", row, stage, next: onPage ? "page" : "discord" };
}

/**
 * Finds where a member stands in a guild, as the bot reads it: their latest
 * row counts only for the stay it was made in, and a member who waits still
 * does while the module is off, since the bot lets them pass.
 */
async function resolveStanding(
	guildId: Snowflake,
	userId: Snowflake,
	enabled: boolean,
	now: number,
): Promise<VerifyStanding> {
	const row = await fetchLatestVerificationMember(db.orm, guildId, userId);
	const nothing: VerifyStanding = { state: enabled ? "notStopped" : "unavailable" };
	if (row === null) return nothing;

	const membership = await readMembership(guildId, userId);
	const isMember = membership.kind === "member";
	if (isMember && !isOfCurrentStay(row, membership.joinedAt)) return nothing;

	if (row.status === "Waiting") {
		if (membership.kind === "gone") return { state: enabled ? "left" : "unavailable" };
		const { stages } = await verificationStageStore.read(guildId);
		return resolveWaiting({ enabled, membership, now, row, stages });
	}

	if (!enabled) return nothing;
	const removed = row.status === "Kicked" || row.status === "Banned" || row.status === "Left";
	// Who was removed and is a member is back, and the new stay has no row.
	return removed && isMember ? nothing : { state: RESOLVED_STATES[row.status] };
}

/**
 * Measures the trust of a member who waits, with what the guild checks: the
 * age of the rule that flagged them, the shared ban list, the linked accounts.
 */
async function measureWaitingMember(input: {
	guildId: Snowflake;
	settings: ReadonlyGuildData;
	account: VerifyAccount;
	row: VerificationMemberRecord;
	now: number;
}): Promise<{ trust: VerificationTrustResult; connectionsGranted: boolean; sharedBan: boolean }> {
	const { guildId, settings, account, row, now } = input;
	const checks = {
		connections: settings.verificationConnections,
		sharedBans: settings.verificationSharedBans,
	};
	const [rule, sharedBan, linked] = await Promise.all([
		row.ruleId === null ? null : fetchVerificationRuleRow(db.orm, guildId, row.ruleId),
		checks.sharedBans ? isOnJoinGuardSharedBanList(db.orm, account.user.id) : false,
		checks.connections ? readLinkedAccounts(account.accessToken) : { granted: false, count: 0 },
	]);

	const trust = measureVerificationTrust({
		accountCreatedAt: DiscordSnowflake.timestampFrom(account.user.id),
		now,
		ruleAccountAgeMax: rule?.accountAgeMax ?? null,
		checks,
		sharedBan,
		linkedAccounts: linked.count,
		publicFlags: account.user.public_flags ?? 0,
		hasAvatar: account.user.avatar !== null,
		minimumTrust: minimumTrustOf(settings),
	});
	return { trust, connectionsGranted: linked.granted, sharedBan };
}

/** What a member who waits does next, with the trust measured for a `Trust` stage. */
async function readStep(
	standing: Extract<VerifyStanding, { state: "waiting" }>,
	input: { guildId: Snowflake; settings: ReadonlyGuildData; account: VerifyAccount; now: number },
): Promise<VerificationVerifyStep> {
	const { next, row, stage } = standing;
	if (stage === null || next === "discord") {
		return { kind: "discord", stageName: stage?.name ?? null };
	}
	if (next === "nativeOnboarding") return { kind: "nativeOnboarding", stageName: stage.name };

	const { settings } = input;
	const asksCaptcha = stage.challenge === "Captcha" || settings.verificationCaptcha;
	const base = {
		memberRowId: row.id,
		stageId: stage.id,
		stageName: stage.name,
		// The time of a stage runs out only while the module is on.
		expiresAt: settings.verificationEnabled ? getStageDeadline(stage, row) : null,
		captchaSiteKey: asksCaptcha ? useRuntimeConfig().public.turnstileSiteKey || null : null,
	};
	if (stage.challenge === "Captcha") return { kind: "captcha", ...base };

	const { trust, connectionsGranted } = await measureWaitingMember({ ...input, row });
	return {
		kind: "trust",
		...base,
		captcha: settings.verificationCaptcha,
		minimumTrust: minimumTrustOf(settings),
		trust,
		needsConnections: settings.verificationConnections && !connectionsGranted,
	};
}

/**
 * What the verification page of a guild shows the signed-in member: the
 * guild, where the member stands, what the page checks, and when they wait,
 * the stage they pass next: on the page with the trust their account has now,
 * or what to do in Discord.
 *
 * `needsConnections` is the page's cue to sign in again with that scope: the
 * guild reads linked accounts, and the sign-in did not grant `connections`.
 */
export async function readVerificationVerifyPage(
	event: H3Event,
	guildId: Snowflake,
	now = Date.now(),
): Promise<VerificationVerifyPage> {
	const [{ guild, botPresent }, settings, account] = await Promise.all([
		readVerifyGuild(event, guildId),
		readFreshSettings(guildId),
		readVerifyAccount(event),
	]);

	const page = { signedIn: true, guild, checks: checksOf(settings) } as const;
	if (!botPresent) return { ...page, state: "unavailable" };

	const standing = await resolveStanding(
		guildId,
		account.user.id,
		settings.verificationEnabled,
		now,
	);
	if (standing.state !== "waiting") return { ...page, state: standing.state };
	return {
		...page,
		state: "waiting",
		step: await readStep(standing, { guildId, settings, account, now }),
	};
}

/**
 * Checks the Turnstile token of a stage that asks for a captcha. A site with
 * no Turnstile secret refuses rather than skipping the check.
 */
async function assertCaptcha(token: string | undefined): Promise<void> {
	const secret = useRuntimeConfig().turnstileSecretKey;
	if (!secret) throw new VerificationVerifyError("captchaUnavailable");

	const result = await verifyTurnstileToken(secret, token);
	if (result.ok) return;
	throw new VerificationVerifyError(
		result.reason === "unreachable" ? "captchaUnavailable" : "captcha",
	);
}

/**
 * Measures the trust again and refuses a member who does not reach what the
 * guild asks for, or who is on the shared ban list when the guild checks it.
 */
async function assertTrusted(
	input: Parameters<typeof measureWaitingMember>[0],
): Promise<VerificationTrustResult> {
	const { trust, sharedBan } = await measureWaitingMember(input);
	if (sharedBan) throw new VerificationVerifyError("sharedBan");
	if (trust.level < minimumTrustOf(input.settings)) {
		throw new VerificationVerifyError("trust", { level: trust.level, missing: trust.missing });
	}
	return trust;
}

/**
 * Lets the signed-in member pass the stage the page showed: they must still
 * wait on it. For a `Trust` stage the trust is measured again, and the captcha
 * is checked last, so a token is not spent on a member who cannot pass. Then a
 * `Trust` or a `Captcha` request is written and announced for the bot.
 *
 * @returns The ID of the request, and the trust of a `Trust` stage.
 * @throws {@linkcode VerificationVerifyError} With why the member cannot pass.
 */
export async function submitVerificationStage(
	event: H3Event,
	guildId: Snowflake,
	body: VerificationVerifyBody,
	now = Date.now(),
): Promise<{ requestId: string; trust: VerificationTrust | null }> {
	const [{ botPresent }, settings, account] = await Promise.all([
		readVerifyGuild(event, guildId),
		readFreshSettings(guildId),
		readVerifyAccount(event),
	]);
	if (!botPresent) throw new VerificationVerifyError("unavailable");

	const userId = account.user.id;
	const standing = await resolveStanding(guildId, userId, settings.verificationEnabled, now);
	if (standing.state === "unavailable") throw new VerificationVerifyError("unavailable");
	const isShownStage =
		standing.state === "waiting" &&
		standing.next === "page" &&
		standing.row.id === body.memberRowId &&
		standing.stage?.id === body.stageId;
	if (!isShownStage) throw new VerificationVerifyError("notWaiting");

	const { row, stage } = standing;
	const target = { guildId, userId, memberRowId: row.id, stageId: body.stageId };
	if (stage?.challenge === "Captcha") {
		await assertCaptcha(body.turnstileToken);
		return {
			requestId: await submitVerificationRequest({ kind: "Captcha", ...target }),
			trust: null,
		};
	}

	const trust = await assertTrusted({ guildId, settings, account, row, now });
	if (settings.verificationCaptcha) await assertCaptcha(body.turnstileToken);
	const requestId = await submitVerificationRequest({
		kind: "Trust",
		...target,
		trust: trust.level,
		linkedAccounts: trust.linkedAccounts,
	});
	return { requestId, trust: trust.level };
}

/** The signed-in member's Discord ID, for the routes that only need who they are. */
export async function readVerifyMemberId(event: H3Event): Promise<Snowflake> {
	const { user } = await getCurrentUser(event);
	return user.id;
}

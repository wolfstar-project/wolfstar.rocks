import type { JoinGuardVerifyResponse } from "#shared/utils/join-guard";
import { readJoinGuardVerifyGuildParam } from "#server/utils/join-guard/route";
import {
	readJoinGuardVerifyGuestPage,
	readJoinGuardVerifyPage,
	throwJoinGuardVerifyError,
} from "#server/utils/join-guard/verify";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";
import { setResponseHeader } from "nitro/h3";

defineRouteMeta({
	openAPI: {
		operationId: "getVerifyGuild",
		description:
			'`GET /api/verify/:guild`: what the verification page of a guild shows. Signed in, a `JoinGuardVerifyPage` (`signedIn: true`); signed out, a `JoinGuardVerifyGuestPage` (`signedIn: false`) with only the guild and what its page checks, for the sign-in card. 404 `{ code: "unknownGuild" }` for a guild neither the bot nor the member is in (signed out: the bot is not in it).',
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							anyOf: [
								{
									type: "object",
									properties: {
										guild: { type: "object" },
										state: { type: "string" },
										checks: { type: "object" },
										minimumTrust: { type: "number" },
										trust: { anyOf: [{ type: "null" }, { type: "object" }] },
										needsConnections: { type: "boolean" },
										captchaSiteKey: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										onboarding: {
											anyOf: [{ type: "null" }, { type: "object" }],
										},
										signedIn: { type: "boolean" },
									},
								},
								{
									type: "object",
									properties: {
										signedIn: { type: "boolean" },
										guild: { type: "object" },
										checks: { type: "object" },
									},
								},
							],
						},
					},
				},
			},
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

/**
 * `GET /api/verify/:guild`: what the verification page of a guild shows.
 * Signed in, a `JoinGuardVerifyPage` (`signedIn: true`); signed out, a
 * `JoinGuardVerifyGuestPage` (`signedIn: false`) with only the guild and what
 * its page checks, for the sign-in card. 404 `{ code: "unknownGuild" }` for a
 * guild neither the bot nor the member is in (signed out: the bot is not in it).
 */
export default defineWrappedResponseHandler(
	async (event): Promise<JoinGuardVerifyResponse> => {
		const guildId = readJoinGuardVerifyGuildParam(event);
		setResponseHeader(event, "Cache-Control", "private, no-store");

		// Signed in or not: the route takes both, so it reads the session itself.
		const session = await getUserSession(event).catch(() => null);
		const page = session?.user
			? readJoinGuardVerifyPage(event, guildId)
			: readJoinGuardVerifyGuestPage(guildId);
		return page.catch(throwJoinGuardVerifyError);
	},
	{
		auth: false,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

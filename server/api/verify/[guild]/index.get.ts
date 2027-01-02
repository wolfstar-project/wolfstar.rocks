import type { VerificationVerifyResponse } from "#shared/utils/verification";
import { readVerificationVerifyGuildParam } from "#server/utils/verification/route";
import {
	readVerificationVerifyGuestPage,
	readVerificationVerifyPage,
	throwVerificationVerifyError,
} from "#server/utils/verification/verify";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getVerifyGuild",
		description:
			'`GET /api/verify/:guild`: what the verification page of a guild shows. Signed in, a `VerificationVerifyPage` (`signedIn: true`), whose `step` says what a member who waits does next; signed out, a `VerificationVerifyGuestPage` (`signedIn: false`) with only the guild and what its page checks, for the sign-in card. 404 `{ code: "unknownGuild" }` for a guild neither the bot nor the member is in (signed out: the bot is not in it).',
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
										step: { type: "object" },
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
 * Signed in, a `VerificationVerifyPage` (`signedIn: true`), whose `step` says
 * what a member who waits does next; signed out, a
 * `VerificationVerifyGuestPage` (`signedIn: false`) with only the guild and what
 * its page checks, for the sign-in card. 404 `{ code: "unknownGuild" }` for a
 * guild neither the bot nor the member is in (signed out: the bot is not in it).
 */
export default defineWrappedResponseHandler(
	async (event): Promise<VerificationVerifyResponse> => {
		const guildId = readVerificationVerifyGuildParam(event);
		event.res.headers.set("Cache-Control", "private, no-store");

		// Signed in or not: the route takes both, so it reads the session itself.
		const session = await getUserSession(event).catch(() => null);
		const page = session?.user
			? readVerificationVerifyPage(event, guildId)
			: readVerificationVerifyGuestPage(guildId);
		return page.catch(throwVerificationVerifyError);
	},
	{
		auth: false,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

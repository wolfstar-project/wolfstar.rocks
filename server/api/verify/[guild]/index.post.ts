import { readJoinGuardVerifyGuildParam, parseJoinGuardInput } from "#server/utils/join-guard/route";
import {
	submitJoinGuardVerification,
	throwJoinGuardVerifyError,
} from "#server/utils/join-guard/verify";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { JoinGuardVerifyBodySchema } from "#shared/schemas/join-guard";
import { useLogger } from "evlog";
import { defineRouteMeta } from "nitro";
import { readBody, setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "postVerifyGuild",
		description:
			"`POST /api/verify/:guild` (signed in): lets the member who waits at the checkpoint pass, with `{ turnstileToken? }` (a `JoinGuardVerifyBody`). Answers 202 `{ id }` of the `Pass` request; see `GET /api/verify/:guild/requests/:request` for how it went. Refusals, with `{ code }`: 409 `unavailable` or `notWaiting`; 403 `sharedBan`, `captcha`, or `trust` (with `level` and `missing`, the `JoinGuardTrustGap`s); 503 `captchaUnavailable` when the guild asks for a captcha the site cannot check (no Turnstile secret, or Cloudflare unreachable).",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: false,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: { turnstileToken: { type: "string", maxLength: 2048 } },
					},
				},
			},
			description: "Validated by JoinGuardVerifyBodySchema.",
		},
		responses: {
			"202": {
				description: "Accepted",
				content: {
					"application/json": {
						schema: { type: "object", properties: { id: { type: "string" } } },
					},
				},
			},
			"401": { description: "Unauthorized" },
			"409": { description: "Conflict" },
		},
	},
});

/**
 * `POST /api/verify/:guild` (signed in): lets the member who waits at the
 * checkpoint pass, with `{ turnstileToken? }` (a `JoinGuardVerifyBody`).
 * Answers 202 `{ id }` of the `Pass` request; see
 * `GET /api/verify/:guild/requests/:request` for how it went. Refusals, with
 * `{ code }`: 409 `unavailable` or `notWaiting`; 403 `sharedBan`, `captcha`,
 * or `trust` (with `level` and `missing`, the `JoinGuardTrustGap`s); 503
 * `captchaUnavailable` when the guild asks for a captcha the site cannot
 * check (no Turnstile secret, or Cloudflare unreachable).
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const guildId = readJoinGuardVerifyGuildParam(event);
		const body = parseJoinGuardInput(JoinGuardVerifyBodySchema, (await readBody(event)) ?? {});

		const { requestId, trust } = await submitJoinGuardVerification(event, guildId, body).catch(
			throwJoinGuardVerifyError,
		);

		useLogger(event).set({ joinGuard: { guildId, requestId, trust: trust.level } });
		setResponseStatus(event, 202);
		return { id: requestId };
	},
	{
		auth: true,
		onError(log, error) {
			log.error(error);
		},
		// A member passes once; a few tries cover a captcha that expired. The
		// route's own window, so the page's polling does not spend it. A refused
		// try counts too: every refusal is an error, and trust is measured from
		// Discord on each one.
		rateLimit: {
			countFailures: true,
			enabled: true,
			limit: 5,
			scope: "route",
			window: minutes(1),
		},
	},
);

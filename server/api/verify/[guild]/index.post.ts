import {
	readVerificationVerifyGuildParam,
	parseVerificationInput,
} from "#server/utils/verification/route";
import {
	submitVerificationStage,
	throwVerificationVerifyError,
} from "#server/utils/verification/verify";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { VerificationVerifyBodySchema } from "#shared/schemas/verification";
import { useLogger } from "evlog";
import { defineRouteMeta } from "nitro";
import { readBody } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "postVerifyGuild",
		description:
			"`POST /api/verify/:guild` (signed in): lets the member who waits pass the `Trust` or the `Captcha` stage the page showed, with `{ memberRowId, stageId, turnstileToken? }` (a `VerificationVerifyBody`). Answers 202 `{ id }` of the request; see `GET /api/verify/:guild/requests/:request` for how it went. Refusals, with `{ code }`: 409 `unavailable` or `notWaiting`; 403 `sharedBan`, `captcha`, or `trust` (with `level` and `missing`, the `VerificationTrustGap`s); 503 `captchaUnavailable` when the stage asks for a captcha the site cannot check (no Turnstile secret, or Cloudflare unreachable).",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							memberRowId: { type: "string", pattern: String.raw`^\d{1,18}$` },
							stageId: { type: "string", pattern: String.raw`^\d{1,18}$` },
							turnstileToken: { type: "string", maxLength: 2048 },
						},
						required: ["memberRowId", "stageId"],
					},
				},
			},
			description: "Validated by VerificationVerifyBodySchema.",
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
 * `POST /api/verify/:guild` (signed in): lets the member who waits pass the
 * `Trust` or the `Captcha` stage the page showed, with
 * `{ memberRowId, stageId, turnstileToken? }` (a `VerificationVerifyBody`).
 * Answers 202 `{ id }` of the request; see
 * `GET /api/verify/:guild/requests/:request` for how it went. Refusals, with
 * `{ code }`: 409 `unavailable` or `notWaiting`; 403 `sharedBan`, `captcha`,
 * or `trust` (with `level` and `missing`, the `VerificationTrustGap`s); 503
 * `captchaUnavailable` when the stage asks for a captcha the site cannot
 * check (no Turnstile secret, or Cloudflare unreachable).
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const guildId = readVerificationVerifyGuildParam(event);
		const body = parseVerificationInput(VerificationVerifyBodySchema, await readBody(event));

		const { requestId, trust } = await submitVerificationStage(event, guildId, body).catch(
			throwVerificationVerifyError,
		);

		useLogger(event).set({ verification: { guildId, requestId, trust } });
		event.res.status = 202;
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

import {
	antiNukeWriter,
	auditAntiNukeDenial,
	auditAntiNukePolicyChange,
	authorizeAntiNukeManager,
	readAntiNukeCategoryParam,
	throwInvalidAntiNukeBody,
} from "#server/utils/anti-nuke/route";
import { setAntiNukePolicy } from "#server/utils/anti-nuke/write";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { parseAntiNukePolicyData } from "#shared/utils/anti-nuke";
import { defineRouteMeta } from "nitro";
import { readBody, setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "putGuildsGuildAntinukePoliciesCategory",
		description:
			"`PUT /api/guilds/:guild/antinuke/policies/:category`: sets the policy of a category: `enabled`, `threshold`, `window` in seconds, `punishment`, and `duration` in seconds for a `Timeout`. Only the owner and the immune users may. It answers 201 for a category that had the default, 200 for one that had a row.",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							enabled: { type: "boolean" },
							threshold: { type: "integer" },
							window: { type: "integer" },
							punishment: { enum: ["StripRoles", "Timeout", "Kick", "Ban"] },
							duration: { type: ["integer", "null"] },
						},
						required: ["enabled", "threshold", "window", "punishment"],
					},
				},
			},
			description: "Validated by parseAntiNukePolicyData.",
		},
		responses: {
			"200": { description: "OK" },
			"201": { description: "Created" },
			"400": { description: "Bad Request" },
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

/**
 * `PUT /api/guilds/:guild/antinuke/policies/:category`: sets the policy of a
 * category. The trust of the writer is read under the Anti-Nuke's lock, in the
 * write's own transaction.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild, member } = useManagedGuild(event);
		const category = readAntiNukeCategoryParam(event);

		const parsed = parseAntiNukePolicyData(await readBody(event));
		if (parsed.errors) throwInvalidAntiNukeBody(parsed.errors);

		const { after, before } = await setAntiNukePolicy(
			guild.id,
			antiNukeWriter(event),
			category,
			parsed.data,
		).catch((error: unknown) =>
			auditAntiNukeDenial(event, error, {
				guildId: guild.id,
				userId: member.user.id,
				username: member.user.username,
			}),
		);

		auditAntiNukePolicyChange(event, category, before, after);
		setResponseStatus(event, before === null ? 201 : 200);
		return { ...after, isDefault: false };
	},
	{
		auth: true,
		authorize: authorizeAntiNukeManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(1) },
	},
);

import {
	antiNukeWriter,
	auditAntiNukeDenial,
	auditAntiNukePolicyChange,
	authorizeAntiNukeManager,
	readAntiNukeCategoryParam,
} from "#server/utils/anti-nuke/route";
import { restoreAntiNukePolicy } from "#server/utils/anti-nuke/write";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { DEFAULT_ANTI_NUKE_POLICIES } from "#shared/utils/anti-nuke";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "deleteGuildsGuildAntinukePoliciesCategory",
		description:
			"`DELETE /api/guilds/:guild/antinuke/policies/:category`: puts the default of the bot back for a category, by deleting its row. Only the owner and the immune users may. It answers 404 for a category with no row.",
		security: [{ secureSession: [] }, { localSession: [] }],
		responses: {
			"200": { description: "OK" },
			"400": { description: "Bad Request" },
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"404": { description: "Not Found" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

/** `DELETE /api/guilds/:guild/antinuke/policies/:category`: the default of the bot, back for a category. */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild, member } = useManagedGuild(event);
		const category = readAntiNukeCategoryParam(event);

		const { before } = await restoreAntiNukePolicy(
			guild.id,
			antiNukeWriter(event),
			category,
		).catch((error: unknown) =>
			auditAntiNukeDenial(event, error, {
				guildId: guild.id,
				userId: member.user.id,
				username: member.user.username,
			}),
		);

		auditAntiNukePolicyChange(event, category, before, null);
		return { ...DEFAULT_ANTI_NUKE_POLICIES[category], isDefault: true };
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

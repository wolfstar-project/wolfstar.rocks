import { flattenRole } from "#server/utils/ApiTransformers";
import { getGuild, getCurrentMember, canManage } from "#server/utils/discord/index";
import { useApi, getGuildParam } from "#server/utils/shared";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { isNullOrUndefined } from "@sapphire/utilities/isNullish";
import { createError, useLogger } from "evlog";
import { defineRouteMeta } from "nitro";
import { getRouterParam } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildRolesRole",
		security: [{ secureSession: [] }, { localSession: [] }],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								color: { type: "number" },
								guildId: { type: "string" },
								hoist: { type: "boolean" },
								id: { type: "string" },
								icon: { anyOf: [{ type: "null" }, { type: "string" }] },
								managed: { type: "boolean" },
								mentionable: { type: "boolean" },
								name: { type: "string" },
								permissions: { type: "string" },
								rawPosition: { type: "number" },
							},
						},
					},
				},
			},
			"400": { description: "Bad Request" },
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"404": { description: "Not Found" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
			"500": { description: "Internal Server Error" },
		},
	},
});

export default defineWrappedResponseHandler(
	async (event) => {
		const api = useApi();
		const log = useLogger(event);

		const guildId = getGuildParam(event);
		log.set({ guild: { id: guildId } });

		const guild = await getGuild(guildId);
		if (!guild) {
			throw createError({
				message: "Guild not found",
				status: 404,
				why: `The bot is not a member of guild ${guildId}`,
				fix: "check bot is a member of the guild",
			});
		}

		const currentMember = await getCurrentMember(event, guild.id);
		log.set({ member: { id: currentMember.user.id } });

		await canManage(guild, currentMember);

		const roleId = getRouterParam(event, "role");
		if (isNullOrUndefined(roleId)) {
			throw createError({
				message: "Role ID is required",
				status: 400,
				why: "No role ID was provided in the request path",
				fix: "Include a valid role snowflake ID in the URL",
			});
		}
		log.set({ role: { id: roleId } });

		const role = await api.guilds.getRole(guild.id, roleId).catch((error) => {
			log.error(error);
			throw createError({
				message: "Failed to fetch role",
				status: 500,
				why: `Discord API error while fetching role ${roleId} for guild ${guildId}`,
				cause: error,
			});
		});

		return flattenRole(guild.id, role);
	},
	{
		auth: true,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(5) },
	},
);

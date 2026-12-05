import { flattenMember } from "#server/utils/ApiTransformers";
import { getGuild, getCurrentMember, canManage } from "#server/utils/discord/index";
import { useApi, getGuildParam } from "#server/utils/shared";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { useLogger, createError } from "evlog";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildMembers",
		security: [{ secureSession: [] }, { localSession: [] }],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "array",
							items: {
								type: "object",
								properties: {
									guildId: { type: "string" },
									id: { type: "string" },
									joinedTimestamp: {
										anyOf: [{ type: "null" }, { type: "number" }],
									},
									premiumSinceTimestamp: {
										anyOf: [{ type: "null" }, { type: "number" }],
									},
									roles: { type: "array", items: { type: "object" } },
									user: { type: "object" },
								},
							},
						},
					},
				},
			},
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"404": { description: "Not Found" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
			"500": { description: "Internal Server Error" },
		},
		description:
			"List the guild members visible to a manager. The handler is method-neutral; GET is the documented read operation.",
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

		const member = await getCurrentMember(event, guild.id);
		log.set({ member: { id: member.user.id } });
		await canManage(guild, member);

		const members = await api.guilds.getMembers(guildId).catch((error) => {
			throw createError({
				message: "Failed to fetch members from Discord",
				status: 500,
				why: "Discord API returned an error when fetching the guild's member list",
				cause: error,
			});
		});

		log.set({ result: { memberCount: members.length } });
		return members.map((member) => flattenMember(member, guild));
	},
	{
		auth: true,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(5) },
	},
);

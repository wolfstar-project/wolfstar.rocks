import { flattenMember } from "#server/utils/ApiTransformers";
import { getGuild, getCurrentMember, canManage, getMember } from "#server/utils/discord/index";
import { getGuildParam } from "#server/utils/shared";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { isNullOrUndefined } from "@sapphire/utilities/isNullish";
import { createError, useLogger } from "evlog";
import { defineRouteMeta } from "nitro";
import { getRouterParam } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildMembersMember",
		security: [{ secureSession: [] }, { localSession: [] }],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								guildId: { type: "string" },
								id: { type: "string" },
								joinedTimestamp: { anyOf: [{ type: "null" }, { type: "number" }] },
								premiumSinceTimestamp: {
									anyOf: [{ type: "null" }, { type: "number" }],
								},
								roles: { type: "array", items: { type: "object" } },
								user: {
									type: "object",
									properties: {
										avatar: { anyOf: [{ type: "null" }, { type: "string" }] },
										discriminator: { type: "string" },
										globalName: {
											anyOf: [{ type: "null" }, { type: "string" }],
										},
										bot: { type: "boolean" },
										id: { type: "string" },
										username: { type: "string" },
									},
								},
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
		},
	},
});

export default defineWrappedResponseHandler(
	async (event) => {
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

		const memberId = getRouterParam(event, "member");
		if (isNullOrUndefined(memberId)) {
			throw createError({
				message: "Member ID is required",
				status: 400,
				why: "No member ID was provided in the request path",
				fix: "Include a valid member snowflake ID in the URL",
			});
		}
		log.set({ targetMember: { id: memberId } });

		const member = await getMember(guild.id, memberId);

		return flattenMember(member, guild);
	},
	{
		auth: true,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(5) },
	},
);

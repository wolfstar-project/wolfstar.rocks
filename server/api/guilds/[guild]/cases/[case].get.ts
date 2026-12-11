import { readSettings } from "#server/database/settings/functions";
import { memberPermissions } from "#server/utils/discord/admin";
import { canManage, getCurrentMember, getGuild } from "#server/utils/discord/index";
import { isCaseModerator } from "#server/utils/moderation/access";
import { readCaseDetail } from "#server/utils/moderation/case-detail";
import { getGuildParam } from "#server/utils/shared";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { parseCaseReference } from "#shared/utils/case-reference";
import { createError, useLogger } from "evlog";
import { defineRouteMeta } from "nitro";
import { getRouterParam } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildCasesCase",
		description:
			"`GET /api/guilds/:guild/cases/:case`: one moderation case with what the list leaves out: the note only the moderators read (left out for anyone below that level), the proof, why and when it was closed, and the history of its edits, the latest first.",
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{ name: "guild", in: "path", required: true, schema: { type: "string" } },
			{
				name: "case",
				in: "path",
				required: true,
				schema: { type: "string" },
				description: "The ID of the case, or its number.",
			},
		],
		responses: {
			"200": {
				description: "OK",
				content: { "application/json": { schema: { type: "object" } } },
			},
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"404": { description: "Not Found" },
			"429": { description: "Too Many Requests" },
		},
	},
});

export default defineWrappedResponseHandler(
	async (event) => {
		const guildId = getGuildParam(event);
		// A case is named by its ID or by its number, which old links and searches still carry.
		const reference = parseCaseReference(getRouterParam(event, "case"));
		if (!reference) throw createError({ message: "Case not found", status: 404 });
		useLogger(event).set({
			case: { id: reference.kind === "hash" ? reference.hash : reference.number },
		});

		// The note and the history of the note are for the moderators, as the dialog says:
		// opening the dashboard is not enough to read them.
		const guild = await getGuild(guildId);
		if (!guild) throw createError({ message: "Guild not found", status: 404 });
		const member = await getCurrentMember(event, guild.id);
		const includeStaffNote = isCaseModerator({
			userId: member.user.id,
			ownerId: guild.owner_id,
			roleIds: member.roles,
			permissions: memberPermissions(guild, member),
			settings: await readSettings(guild.id),
		});

		const detail = await readCaseDetail(guildId, reference, { includeStaffNote });
		if (!detail) throw createError({ message: "Case not found", status: 404 });
		return detail;
	},
	{
		auth: true,
		// Read like the list: who may open the dashboard may read the cases.
		authorize: async (event) => {
			const guildId = getGuildParam(event);
			const guild = await getGuild(guildId);
			if (!guild) throw createError({ message: "Guild not found", status: 404 });
			const member = await getCurrentMember(event, guild.id);
			useLogger(event).set({ guild: { id: guildId }, member: { id: member.user.id } });
			await canManage(guild, member);
		},
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 30, window: seconds(60) },
	},
);

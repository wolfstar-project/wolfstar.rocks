import type { AntiNukeIncidentPage, AntiNukeMember } from "#shared/utils/anti-nuke";
import { db } from "#server/database/prisma";
import { fetchAntiNukeIncidentPage } from "#server/database/settings/antinuke/storage";
import { authorizeAntiNukeManager } from "#server/utils/anti-nuke/route";
import { resolveGuildMembers } from "#server/utils/audit/resolve-members";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { parseJoinGuardInput } from "#server/utils/join-guard/route";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { AntiNukeIncidentQuerySchema } from "#shared/schemas/anti-nuke";
import { avatarURL } from "#shared/utils/discord";
import { defineRouteMeta } from "nitro";
import { setResponseHeader } from "nitro/h3";
import { getQuery } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildAntinukeIncidents",
		description:
			'`GET /api/guilds/:guild/antinuke/incidents?before=<id>&limit=<n>`: a page of the incidents the Anti-Nuke recorded (the bot keeps 90 days), newest first, with the members they name resolved. `limit` defaults to 20 and is 50 at most; a `before` or a `limit` that is not valid answers 400 `{ code: "invalid", errors }`. The incidents are read only: the buttons of the bot in Discord return the roles or dismiss one.',
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{ name: "guild", in: "path", required: true, schema: { type: "string" } },
			{
				name: "before",
				in: "query",
				required: false,
				schema: { type: "string", pattern: "^\\d{1,18}$" },
			},
			{
				name: "limit",
				in: "query",
				required: false,
				schema: { type: "integer", minimum: 1, maximum: 50, default: 20 },
			},
		],
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								incidents: { type: "array", items: { type: "object" } },
								nextBefore: { anyOf: [{ type: "null" }, { type: "string" }] },
								members: { type: "object" },
							},
						},
					},
				},
			},
			"400": { description: "Bad Request" },
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

/**
 * `GET /api/guilds/:guild/antinuke/incidents`: a page of the incidents, newest
 * first. Any manager reads them; the buttons that close one stay in Discord.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<AntiNukeIncidentPage> => {
		const { guild } = useManagedGuild(event);
		const { before, limit } = parseJoinGuardInput(
			AntiNukeIncidentQuerySchema,
			getQuery(event),
			"query",
		);

		const page = await fetchAntiNukeIncidentPage(db.orm, guild.id, { before, limit });
		const named = page.incidents.flatMap((incident) =>
			incident.resolvedBy === null
				? [incident.executorId]
				: [incident.executorId, incident.resolvedBy],
		);
		const found = await resolveGuildMembers(guild.id, named);

		const members: Record<string, AntiNukeMember> = {};
		for (const [id, member] of found) {
			members[id] = {
				avatarUrl: member.user.avatar === null ? null : avatarURL(member.user),
				displayName: member.nick ?? member.user.global_name ?? member.user.username,
				id,
			};
		}

		setResponseHeader(event, "Cache-Control", "private, no-store");
		return { ...page, members };
	},
	{
		auth: true,
		authorize: authorizeAntiNukeManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

import type { APIGuildMember } from "discord-api-types/v10";
import { flattenMember } from "#server/utils/ApiTransformers";
import { authorizeGuildManager, useManagedGuild } from "#server/utils/guilds/manager";
import { mapWithConcurrency } from "#server/utils/mapWithConcurrency";
import { useApi } from "#server/utils/shared";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import {
	MEMBER_LIST_LIMIT,
	MEMBER_SEARCH_LIMIT,
	MemberSearchQuerySchema,
} from "#shared/schemas/member-search";
import { isSnowflake } from "#shared/utils/snowflake";
import { DiscordAPIError } from "@discordjs/rest";
import { RESTJSONErrorCodes } from "discord-api-types/v10";
import { defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nuxt/server";
import { parse } from "valibot";

defineRouteMeta({
	openAPI: {
		operationId: "getGuildsGuildMembersSearch",
		description:
			"Search by query or resolve a comma-separated list of IDs. With neither, lists the first members of the server.",
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{ name: "guild", in: "path", required: true, schema: { type: "string" } },
			{
				name: "query",
				in: "query",
				required: false,
				schema: { type: "string", minLength: 1, maxLength: 100 },
			},
			{ name: "ids", in: "query", required: false, schema: { type: "string" } },
		],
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
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

/**
 * `GET /api/guilds/:guild/members/search`: the members to pick from, for the
 * dashboard access rules and the command permissions. `query` searches the
 * names (a pasted id is looked up as such); `ids` resolves members already
 * picked, and leaves out those no longer in the server; with neither, the
 * first members of the server are listed, for the picker to show on opening.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const input = await getValidatedQuery(event, (query) =>
			parse(MemberSearchQuerySchema, query),
		);
		const api = useApi();

		const lookUp = (id: string): Promise<APIGuildMember | null> =>
			api.guilds.getMember(guild.id, id).catch((error: unknown) => {
				if (
					error instanceof DiscordAPIError &&
					error.code === RESTJSONErrorCodes.UnknownMember
				) {
					return null;
				}
				throw error;
			});

		let members: (APIGuildMember | null)[];
		if ("ids" in input) {
			members = await mapWithConcurrency(input.ids, 5, lookUp);
		} else if (!("query" in input)) {
			members = await api.guilds.getMembers(guild.id, { limit: MEMBER_LIST_LIMIT });
		} else if (isSnowflake(input.query)) {
			members = [await lookUp(input.query)];
		} else {
			members = await api.guilds.searchForMembers(guild.id, {
				query: input.query,
				limit: MEMBER_SEARCH_LIMIT,
			});
		}

		return members
			.filter((member): member is APIGuildMember => member !== null)
			.map((member) => flattenMember(member, guild));
	},
	{
		auth: true,
		authorize: authorizeGuildManager("Insufficient permissions to search members"),
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

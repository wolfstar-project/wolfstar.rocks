import type { MyAppealGuild } from "#shared/utils/my-appeals";
import { getCurrentUser, getGuild } from "#server/utils/discord/index";
import { mapWithConcurrency } from "#server/utils/mapWithConcurrency";
import { readMyAppeals } from "#server/utils/my-appeals/list";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { MyAppealsQuerySchema } from "#shared/schemas/my-appeals";
import { defineRouteMeta } from "nitro";
import { setResponseHeader } from "nitro/h3";
import { getValidatedQuery } from "nuxt/server";
import { parse } from "valibot";

defineRouteMeta({
	openAPI: {
		operationId: "getUsersAppeals",
		description:
			"`GET /api/users/appeals?guild=<id>`: the member's own cases that can be appealed, wait on an appeal, were decided, or cannot be appealed, in the servers the member is in and in the ones of `guild` (repeatable), which a banned member comes with from the bot's direct messages: the cases are read by server, so a server the member left or was banned from is only found when it is named. Answers a `MyAppealsResponse`.",
		security: [{ secureSession: [] }, { localSession: [] }],
		parameters: [
			{
				name: "guild",
				in: "query",
				required: false,
				schema: {
					anyOf: [
						{ type: "string" },
						{ type: "array", items: { type: "string" }, maxItems: 10 },
					],
				},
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
								entries: { type: "array", items: { type: "object" } },
								openCount: { type: "number" },
							},
						},
					},
				},
			},
			"401": { description: "Unauthorized" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

/**
 * `GET /api/users/appeals?guild=<id>`: the member's own cases that can be
 * appealed, wait on an appeal, were decided, or cannot be appealed, in the
 * servers the member is in and in the ones of `guild` (repeatable), which a
 * banned member comes with from the bot's direct messages: the cases are read
 * by server, so a server the member left or was banned from is only found
 * when it is named. Answers a `MyAppealsResponse`.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild: linked = [] } = await getValidatedQuery(event, (query) =>
			parse(MyAppealsQuerySchema, query),
		);

		const { user, guilds } = await getCurrentUser(event);
		const known: MyAppealGuild[] = guilds.map((entry) => ({
			id: entry.id,
			name: entry.name,
			icon: entry.icon ?? null,
		}));
		// A banned member is not in the server any more: the bot has to know it.
		const missing = [...new Set(linked)].filter(
			(id) => !known.some((entry) => entry.id === id),
		);
		const fetched = await mapWithConcurrency(missing, 5, (id) =>
			getGuild(id).catch(() => null),
		);
		for (const guild of fetched) {
			if (guild) known.unshift({ id: guild.id, name: guild.name, icon: guild.icon ?? null });
		}

		setResponseHeader(event, "Cache-Control", "private, no-store");
		return readMyAppeals({ userId: user.id, guilds: known });
	},
	{
		auth: true,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 5, window: seconds(10) },
	},
);

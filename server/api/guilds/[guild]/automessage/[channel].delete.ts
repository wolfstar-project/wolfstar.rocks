import {
	auditAutoChannelChange,
	authorizeAutoChannelManager,
	readChannelParam,
	throwAutoChannelError,
} from "#server/utils/auto-channels/route";
import { clearAutoChannel } from "#server/utils/auto-channels/write";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";
import { setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "deleteGuildsGuildAutomessageChannel",
		description:
			"`DELETE /api/guilds/:guild/automessage/:channel`: stops sending the automatic message of a channel.",
		security: [{ secureSession: [] }, { localSession: [] }],
		responses: {
			"204": { description: "No Content" },
			"401": { description: "Unauthorized" },
			"403": { description: "Forbidden" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
	},
});

/** `DELETE /api/guilds/:guild/automessage/:channel`: stops sending the automatic message of a channel. */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const channelId = readChannelParam(event);

		const before = await clearAutoChannel("autoMessage", guild.id, channelId).catch(
			throwAutoChannelError,
		);

		auditAutoChannelChange(event, "autoMessage", channelId, before, null);
		setResponseStatus(event, 204);
		return null;
	},
	{
		auth: true,
		authorize: authorizeAutoChannelManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(1) },
	},
);

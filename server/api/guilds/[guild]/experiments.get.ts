import type { GuildExperimentsResponse } from "#shared/utils/experiments";
import { eligibleSettings } from "#server/utils/experiments";
import { authorizeGuildManager, useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";

/**
 * `GET /api/guilds/:guild/experiments`: the settings behind an experiment of
 * Ring that the server may use. The page shows the others as absent, and
 * `settings.patch` refuses to turn them on. Not cached: it reads Ring's
 * snapshot, which the server keeps for a minute itself.
 */
export default defineWrappedResponseHandler(
	async (event): Promise<GuildExperimentsResponse> => {
		const { guild } = useManagedGuild(event);
		return { settings: await eligibleSettings(guild.id) };
	},
	{
		auth: true,
		authorize: authorizeGuildManager("Insufficient permissions to read the experiments"),
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 10, window: seconds(10) },
	},
);

import { refreshSessionTokens } from "#server/utils/oauth-tokens";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";

defineRouteMeta({
	openAPI: {
		operationId: "getAuthRefresh",
		responses: {
			"200": { description: "OK" },
			"409": { description: "Conflict" },
			"429": { description: "Too Many Requests" },
		},
		description: "Refresh the Discord session tokens when an account cookie is available.",
	},
});

export default defineWrappedResponseHandler(
	async (event) => {
		await refreshSessionTokens(event);
	},
	{
		auth: false,
		rateLimit: { enabled: true, limit: 3, window: seconds(5) },
	},
);

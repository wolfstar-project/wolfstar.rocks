import { deleteAppealForm } from "#server/utils/appeals/forms";
import {
	auditAppealFormChange,
	authorizeAppealFormManager,
	throwAppealFormError,
} from "#server/utils/appeals/route";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";
import { getRouterParam, setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "deleteGuildsGuildAppealsFormsForm",
		description: "`DELETE /api/guilds/:guild/appeals/forms/:form`: deletes a form.",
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

/** `DELETE /api/guilds/:guild/appeals/forms/:form`: deletes a form. */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const formId = getRouterParam(event, "form") ?? "";

		const form = await deleteAppealForm(guild.id, formId).catch(throwAppealFormError);

		auditAppealFormChange(event, form, null, form.name);
		setResponseStatus(event, 204);
		return null;
	},
	{
		auth: true,
		authorize: authorizeAppealFormManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(1) },
	},
);

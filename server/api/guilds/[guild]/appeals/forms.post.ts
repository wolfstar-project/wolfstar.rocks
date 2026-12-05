import { createAppealForm } from "#server/utils/appeals/forms";
import {
	auditAppealFormChange,
	authorizeAppealFormManager,
	throwAppealFormError,
	throwInvalidFormBody,
} from "#server/utils/appeals/route";
import { parseAppealFormPatch } from "#server/utils/appeals/validation";
import { useManagedGuild } from "#server/utils/guilds/manager";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { defineRouteMeta } from "nitro";
import { readBody, setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "postGuildsGuildAppealsForms",
		description:
			"`POST /api/guilds/:guild/appeals/forms`: creates a form. The body has the `name` and the `questions` of the form, and whatever else it does not take the default of.",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							name: { type: "string" },
							description: { type: ["string", "null"] },
							icon: { type: ["string", "null"] },
							enabled: { type: "boolean" },
							lockReason: { type: ["string", "null"] },
							types: { type: "array", items: { type: "integer" } },
							requiredRoles: { type: "array", items: { type: "string" } },
							restrictedRoles: { type: "array", items: { type: "string" } },
							questions: { type: "array", items: { type: "object" } },
						},
						required: ["name"],
					},
				},
			},
			description: "Validated by parseAppealFormPatch.",
		},
		responses: {
			"201": {
				description: "Created",
				content: {
					"application/json": {
						schema: {
							type: "object",
							properties: {
								id: { type: "string" },
								guildId: { type: "string" },
								name: { type: "string" },
								description: { anyOf: [{ type: "null" }, { type: "string" }] },
								icon: { anyOf: [{ type: "null" }, { type: "string" }] },
								enabled: { type: "boolean" },
								lockReason: { anyOf: [{ type: "null" }, { type: "string" }] },
								types: { type: "array", items: { type: "number" } },
								requiredRoles: { type: "array", items: { type: "string" } },
								restrictedRoles: { type: "array", items: { type: "string" } },
								questions: { type: "array", items: { type: "object" } },
								position: { type: "number" },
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
 * `POST /api/guilds/:guild/appeals/forms`: creates a form. The body has the
 * `name` and the `questions` of the form, and whatever else it does not take
 * the default of.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);

		const body: unknown = await readBody(event);
		const { name } = (typeof body === "object" && body !== null ? body : {}) as {
			name?: unknown;
		};
		if (typeof name !== "string") throwInvalidFormBody(["name: Expected a string."]);

		const parsed = parseAppealFormPatch(body);
		if (parsed.errors) throwInvalidFormBody(parsed.errors);

		const form = await createAppealForm(guild.id, { ...parsed.data, name }).catch(
			throwAppealFormError,
		);

		auditAppealFormChange(event, null, form, form.name);
		setResponseStatus(event, 201);
		return form;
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

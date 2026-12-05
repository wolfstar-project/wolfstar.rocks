import type { AppealForm } from "#shared/utils/appeal-forms";
import { updateAppealForm } from "#server/utils/appeals/forms";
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
import { getRouterParam, readBody } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "patchGuildsGuildAppealsFormsForm",
		description:
			"`PATCH /api/guilds/:guild/appeals/forms/:form`: edits a form. The body has what changes; the fields that are not given keep their value, and the questions are sent whole.",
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
					},
				},
			},
			description: "Validated by parseAppealFormPatch.",
		},
		responses: {
			"200": {
				description: "OK",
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
 * `PATCH /api/guilds/:guild/appeals/forms/:form`: edits a form. The body has
 * what changes; the fields that are not given keep their value, and the
 * questions are sent whole.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const formId = getRouterParam(event, "form") ?? "";
		const body: unknown = await readBody(event);

		// The body is validated against the form the database has inside the
		// write queue, so a role list it does not give is the one it has now.
		let errors: string[] | undefined;
		const change = await updateAppealForm(guild.id, formId, (current) => {
			const parsed = parseAppealFormPatch(body, current);
			errors = parsed.errors;
			return parsed.data ?? null;
		}).catch(throwAppealFormError);
		if (errors) throwInvalidFormBody(errors);

		const changedKeys = Object.keys(change.patch) as (keyof AppealForm)[];
		if (changedKeys.length > 0) {
			const pick = (form: AppealForm) =>
				Object.fromEntries(changedKeys.map((key) => [key, form[key]]));
			auditAppealFormChange(
				event,
				pick(change.before),
				pick(change.after),
				change.before.name,
			);
		}

		return change.after;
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

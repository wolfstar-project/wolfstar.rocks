import { useManagedGuild } from "#server/utils/guilds/manager";
import {
	auditWarnThresholdChange,
	authorizeWarnThresholdManager,
	readCountParam,
	setWarnThreshold,
	throwInvalidWarnThresholdBody,
	throwWarnThresholdError,
} from "#server/utils/warn-thresholds";
import { defineWrappedResponseHandler } from "#server/utils/wrappedEventHandler";
import { parseWarnThresholdData } from "#shared/utils/warn-thresholds";
import { defineRouteMeta } from "nitro";
import { readBody, setResponseStatus } from "nuxt/server";

defineRouteMeta({
	openAPI: {
		operationId: "putGuildsGuildWarnThresholdsCount",
		description:
			"`PUT /api/guilds/:guild/warn-thresholds/:count`: sets what happens at a number of warnings: `action`, `duration` and `period` in seconds. It answers 201 for a number that had none, 200 for one that had it.",
		security: [{ secureSession: [] }, { localSession: [] }],
		requestBody: {
			required: true,
			content: {
				"application/json": {
					schema: {
						type: "object",
						properties: {
							action: { enum: ["Mute", "Kick", "Softban", "Ban", "VoiceKick"] },
							duration: {},
							period: { type: "integer" },
						},
						required: ["action", "period"],
					},
				},
			},
			description: "Validated by parseWarnThresholdData.",
		},
		responses: {
			"200": {
				description: "OK",
				content: {
					"application/json": {
						schema: {
							anyOf: [
								{ type: "null" },
								{
									type: "object",
									properties: {
										count: { type: "number" },
										period: { type: "number" },
										action: { type: "string" },
										duration: { anyOf: [{ type: "null" }, { type: "number" }] },
									},
								},
							],
						},
					},
				},
			},
			"201": {
				description: "Created",
				content: {
					"application/json": {
						schema: {
							anyOf: [
								{ type: "null" },
								{
									type: "object",
									properties: {
										count: { type: "number" },
										period: { type: "number" },
										action: { type: "string" },
										duration: { anyOf: [{ type: "null" }, { type: "number" }] },
									},
								},
							],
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
 * `PUT /api/guilds/:guild/warn-thresholds/:count`: sets what happens at a number of warnings: `action`, `duration`
 * and `period` in seconds. It answers 201 for a number that had none, 200 for one that had it.
 */
export default defineWrappedResponseHandler(
	async (event) => {
		const { guild } = useManagedGuild(event);
		const count = readCountParam(event);

		const parsed = parseWarnThresholdData(await readBody(event));
		if (parsed.errors) throwInvalidWarnThresholdBody(parsed.errors);

		const change = await setWarnThreshold(guild.id, count, parsed.data).catch(
			throwWarnThresholdError,
		);

		auditWarnThresholdChange(event, change, count);
		setResponseStatus(event, change.before === null ? 201 : 200);
		return change.after;
	},
	{
		auth: true,
		authorize: authorizeWarnThresholdManager,
		onError(log, error) {
			log.error(error);
		},
		rateLimit: { enabled: true, limit: 2, window: seconds(1) },
	},
);

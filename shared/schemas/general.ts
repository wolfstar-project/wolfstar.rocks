import { boolean, object, optional, string, type InferOutput } from "valibot";

/**
 * Schema for the General settings form: the language the bot answers in, the
 * time zone of the server, by its IANA name, the style of the dates the bot
 * writes and whether its replies are private to who asked. The server checks
 * the zone against the ones its runtime knows and the style against its list.
 */
export const GeneralSettingsSchema = object({
	language: optional(
		object({
			label: string(),
			value: string(),
		}),
	),
	timezone: optional(string()),
	timeFormat: optional(string()),
	ephemeralResponses: optional(boolean()),
});

export type GeneralSettingsSchemaType = InferOutput<typeof GeneralSettingsSchema>;

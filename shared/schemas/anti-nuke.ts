import {
	maxValue,
	minValue,
	number,
	object,
	optional,
	pipe,
	regex,
	string,
	transform,
} from "valibot";
import { ANTI_NUKE_INCIDENT_PAGE_SIZE } from "../utils/anti-nuke";

/**
 * The query of `GET /api/guilds/:guild/antinuke/incidents`: how many incidents
 * a page has, and the ID of the last incident of the page before, so only older
 * ones are read.
 */
export const AntiNukeIncidentQuerySchema = object({
	before: optional(pipe(string(), regex(/^\d{1,18}$/u, "Expected an incident ID."))),
	limit: optional(
		pipe(
			string(),
			regex(/^\d{1,2}$/u, "Expected a whole number."),
			transform(Number),
			number(),
			minValue(1),
			maxValue(ANTI_NUKE_INCIDENT_PAGE_SIZE.maximum),
		),
		String(ANTI_NUKE_INCIDENT_PAGE_SIZE.default),
	),
});

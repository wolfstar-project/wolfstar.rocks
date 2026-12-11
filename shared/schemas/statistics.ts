import { check, maxLength, object, picklist, pipe, string, transform, unknown } from "valibot";
import { isTimeZone, STATISTICS_WINDOWS } from "../utils/statistics";

/**
 * The query of `GET /api/guilds/:guild/statistics`: how many days, and the
 * IANA zone whose calendar days split them. The zone reaches SQL as a bound
 * parameter; it is checked here so that an unknown one answers 400, not 500.
 */
export const GuildStatisticsQuerySchema = object({
	days: pipe(unknown(), transform(Number), picklist(STATISTICS_WINDOWS)),
	timeZone: pipe(
		string(),
		maxLength(64),
		check((value) => isTimeZone(value), "Expected an IANA time zone"),
	),
});

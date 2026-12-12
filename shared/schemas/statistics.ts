import { check, maxLength, object, picklist, pipe, string, transform, unknown } from "valibot";
import { isTimeZone, STATISTICS_WINDOWS } from "../utils/statistics";

/**
 * The query of `GET /api/guilds/:guild/statistics`: how many days, and the
 * IANA zone whose calendar days split them. The server turns the zone into
 * UTC instants with the same runtime data that checks it here, so an unknown
 * zone answers 400 and SQL never reads the zone itself.
 */
export const GuildStatisticsQuerySchema = object({
	days: pipe(unknown(), transform(Number), picklist(STATISTICS_WINDOWS)),
	timeZone: pipe(
		string(),
		maxLength(64),
		check((value) => isTimeZone(value), "Expected an IANA time zone"),
	),
});

import { array, check, maxLength, object, optional, pipe, string, transform, union } from "valibot";
import { isSnowflake } from "../utils/snowflake";

/** How many servers beside the member's own one request lists: the ones a member was linked from. */
export const MaximumLinkedAppealGuilds = 10;

const GuildSnowflake = pipe(
	string(),
	check((value) => isSnowflake(value), "Expected a Discord snowflake"),
);

/**
 * The query of `GET /api/users/appeals`: the servers a banned member comes
 * from, through the bot's direct messages, when there are some. One `guild`
 * or a repeated one; the output is always a list.
 */
export const MyAppealsQuerySchema = object({
	guild: optional(
		pipe(
			union([
				GuildSnowflake,
				pipe(array(GuildSnowflake), maxLength(MaximumLinkedAppealGuilds)),
			]),
			transform((value) => (Array.isArray(value) ? value : [value])),
		),
	),
});

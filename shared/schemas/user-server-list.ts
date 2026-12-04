import { object, optional, picklist, pipe, transform } from "valibot";

export const UserServerListQuerySchema = object({
	refresh: pipe(
		optional(picklist(["true", "false"]), "false"),
		transform((value) => value === "true"),
	),
});

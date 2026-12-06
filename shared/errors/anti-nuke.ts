import { defineErrorCatalog } from "evlog/catalog";

/**
 * A write of the Anti-Nuke the user is not allowed to make. The bot applies the
 * same two rules to its commands, its menu and its settings route
 * (`getAntiNukeWriteDenial`), and so does every dashboard route that writes the
 * Anti-Nuke's settings or its policies.
 */
export const antiNukeErrors = defineErrorCatalog("antinuke", {
	NOT_TRUSTED: {
		status: 403,
		message: "Only the owner and the immune users change the Anti-Nuke",
		why: "An administrator is who the Anti-Nuke guards against: it could turn the guard off a minute before an attack",
		fix: "Ask the server owner to change it, or to make you immune",
	},
	OWNER_ONLY: {
		status: 403,
		message: "Only the owner changes who is immune to the Anti-Nuke",
		why: "An immune user who could change the lists could make anyone else immune, or take the owner's trusted users out",
		fix: "Ask the server owner to change the immune users and roles",
	},
	UNKNOWN_POLICY: {
		status: 404,
		message: "This category has no policy of its own",
		why: "A category with no row already uses the default of the bot",
		fix: "Nothing to restore",
	},
	UNKNOWN_CATEGORY: {
		status: 400,
		message: "Unknown Anti-Nuke category",
		why: "The path names a category the Anti-Nuke does not count",
		fix: "Use Channels, Roles, Members, Webhooks, Expressions, Bots or Server",
	},
});

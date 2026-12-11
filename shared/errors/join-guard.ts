import { defineErrorCatalog } from "evlog/catalog";

/** A change of the Join Guard's roles the bot could not honour. */
export const joinGuardErrors = defineErrorCatalog("joinguard", {
	SAME_ROLES: {
		status: 422,
		message: "The pending and the verified roles are the same",
		why: "Every member who waits at the checkpoint would hold the role that lets them in",
		fix: "Pick two different roles, or leave one of them empty",
	},
	UNMANAGEABLE_ROLE: {
		status: 422,
		message: "WolfStar cannot manage one of the join guard's roles",
		why: "The role is managed by an integration, is @everyone, or sits at or above WolfStar's highest role",
		fix: "Pick a role below WolfStar's highest role, or move WolfStar's role above it in the server settings",
	},
});

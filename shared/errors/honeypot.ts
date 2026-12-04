import { defineErrorCatalog } from "evlog/catalog";

// The honeypot's channels are refused with 422 when the bot could not carry the
// settings out; `why` gets the permissions the bot lacks at the call site.
const REFUSED = {
	status: 422,
	message: "The honeypot cannot work with these channels",
} as const;

/** A change of the honeypot's channels or action the bot could not carry out. */
export const honeypotErrors = defineErrorCatalog("honeypot", {
	UNKNOWN_CHANNEL: {
		...REFUSED,
		why: "The honeypot channel or its catches channel is not a text channel of the server",
		fix: "Pick a text channel of the server",
	},
	SAME_CHANNEL: {
		...REFUSED,
		why: "The catches would be reported in the honeypot channel itself",
		fix: "Pick another channel for the catches, or none",
	},
	TRAP_PERMISSIONS: {
		...REFUSED,
		why: "WolfStar lacks permissions it needs in the honeypot channel",
		fix: "Give WolfStar the missing permissions in that channel, or pick another one",
	},
	LOG_PERMISSIONS: {
		...REFUSED,
		why: "WolfStar lacks permissions it needs in the catches channel",
		fix: "Give WolfStar the missing permissions in that channel, or pick another one",
	},
});

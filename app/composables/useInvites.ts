/** Staryl's Discord application, which is its bot user too. */
const STARYL_CLIENT_ID = "1489991104672567386";

/**
 * Staryl's invite. With a `guildId` Discord opens with that server already
 * chosen and its picker locked, the way `guildAddURL` does for WolfStar, so an
 * admin who comes from a server's dashboard does not pick the server again.
 */
export function starylInviteURL(guildId?: string | null) {
	// Staryl asks only for what it posts notifications with: View Channel, Send
	// Messages and Embed Links (staryl, `src/lib/utilities/discordUtilities.ts`).
	const base = `https://discord.com/oauth2/authorize?client_id=${STARYL_CLIENT_ID}&permissions=19456&scope=bot%20applications.commands`;
	return guildId ? `${base}&guild_id=${guildId}&disable_guild_select=true` : base;
}

export const useInvites = () => {
	const invites = {
		Staryl: starylInviteURL(),
		WolfStar: `https://discord.com/oauth2/authorize?client_id=${getClientId()}&permissions=534185897078&redirect_uri=${encodeURIComponent(guildRedirectURI())}&response_type=code&scope=bot%20applications.commands`,
	} as const satisfies Record<string, string>;

	return invites;
};

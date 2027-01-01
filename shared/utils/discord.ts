import type { ImageURLOptions, MakeURLOptions } from "@discordjs/rest";
import type { APIAvatarDecorationData, APINameplateData, APIUser } from "discord-api-types/v10";
import type { OauthFlattenedGuild } from "../types/discord";
import { isNullOrUndefined } from "@sapphire/utilities";

// Copies of `DefaultRestOptions.cdn`, `ALLOWED_EXTENSIONS` and `ALLOWED_SIZES` of
// `@discordjs/rest`. This file is in the client's entry chunk, and a value import of
// that package puts the REST client and all of `discord-api-types` in it, on every page.
const CDN_URL = "https://cdn.discordapp.com";
const IMAGE_EXTENSIONS: ReadonlyArray<string> = ["webp", "png", "jpg", "jpeg", "gif"];
const IMAGE_SIZES: ReadonlyArray<number> = [16, 32, 64, 128, 256, 512, 1024, 2048, 4096];

/**
 * Minimal user type that can be used for avatar URL generation
 * Compatible with Discord API user objects (e.g. guild member fetches)
 */
export interface AvatarUser {
	id: string;
	avatar: string | null;
}

function dynamicMakeURL(
	route: string,
	hash: string,
	{ forceStatic = false, ...options }: Readonly<ImageURLOptions> = {},
): string {
	return makeURL(
		route,
		!forceStatic && hash.startsWith("a_") ? { ...options, extension: "gif" } : options,
	);
}

function makeURL(
	route: string,
	{
		allowedExtensions = IMAGE_EXTENSIONS,
		base = CDN_URL,
		extension = "webp",
		size,
		animated,
	}: Readonly<MakeURLOptions> = {},
): string {
	extension = String(extension).toLowerCase();

	if (!allowedExtensions.includes(extension)) {
		throw new RangeError(
			`Invalid extension provided: ${extension}\nMust be one of: ${allowedExtensions.join(", ")}`,
		);
	}

	if (size && !IMAGE_SIZES.includes(size)) {
		throw new RangeError(
			`Invalid size provided: ${size}\nMust be one of: ${IMAGE_SIZES.join(", ")}`,
		);
	}

	const url = new URL(`${base}${route}.${extension}`);

	if (animated !== undefined) {
		url.searchParams.set("animated", String(animated));
	}

	if (size) {
		url.searchParams.set("size", String(size));
	}

	return url.toString();
}

function defaultAvatar(index: number, options?: Readonly<ImageURLOptions>): string {
	return makeURL(`/embed/avatars/${index}`, { ...options, extension: "png" });
}

/**
 * Generate avatar URL for a Discord user
 * @param user - User object (APIUser or minimal AvatarUser)
 * @param options - Image URL options (size, format, etc.)
 * @returns Avatar URL string
 */
export function avatarURL(user: AvatarUser | APIUser, options?: Readonly<ImageURLOptions>): string {
	if (isNullOrUndefined(user.avatar)) {
		return defaultAvatar(Number(BigInt(user.id) >> 22n) % 5, options);
	}

	return dynamicMakeURL(`/avatars/${user.id}/${user.avatar}`, user.avatar, options);
}

/**
 * Minimal guild type that can be used for icon URL generation
 * Compatible with OauthFlattenedGuild and partial guild objects
 */
export interface IconGuild {
	id: string;
	icon: string | null;
	acronym: string;
}

export function guildIconURL(
	guild: IconGuild | OauthFlattenedGuild,
	options?: Readonly<ImageURLOptions>,
): string | null {
	if (isNullOrUndefined(guild.icon)) {
		return null;
	}

	return dynamicMakeURL(`/icons/${guild.id}/${guild.icon}`, guild.icon, options);
}

/**
 * The frame a user wears around their avatar. The preset is an animated PNG;
 * `animated: false` asks the CDN for its first frame only.
 */
export function avatarDecorationURL(
	decoration: APIAvatarDecorationData,
	{ animated = true }: { animated?: boolean } = {},
): string {
	const url = makeURL(`/avatar-decoration-presets/${decoration.asset}`, { extension: "png" });
	return animated ? url : `${url}?passthrough=false`;
}

/**
 * The picture a nameplate paints behind a member's name: its still frame, or
 * the clip (a WebM with transparency) when motion is welcome. The asset is a
 * folder, `nameplates/nameplates/<name>/`, holding both.
 */
export function nameplateURL(
	nameplate: APINameplateData,
	{ animated = false }: { animated?: boolean } = {},
): string {
	return `${CDN_URL}/assets/collectibles/${nameplate.asset}${animated ? "asset.webm" : "static.png"}`;
}

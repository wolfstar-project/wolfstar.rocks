import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

interface TolgeeAuthStore {
	[host: string]:
		| {
				user?: { token?: string };
				projects?: Record<string, { token?: string }>;
		  }
		| undefined;
}

interface ResolveOptions {
	apiUrl: string;
	projectId: number;
	/** `TOLGEE_API_KEY`, when set. */
	envKey?: string;
	/** Text of `~/.config/tolgee/authentication.json`, or `undefined` when there is none. */
	authFile?: string;
}

/** Where `tolgee login` keeps its tokens. */
export const TOLGEE_AUTH_PATH = join(homedir(), ".config/tolgee/authentication.json");

/** The stored login file, or `undefined` when the CLI never logged in. */
export function readTolgeeAuthFile(path = TOLGEE_AUTH_PATH): string | undefined {
	try {
		return readFileSync(path, "utf8");
	} catch {
		return undefined;
	}
}

/**
 * The key to call the Tolgee API with: `TOLGEE_API_KEY`, else the token `tolgee login` stored for
 * the host (a personal access token), else the one stored for the project.
 */
export function resolveTolgeeApiKey({
	apiUrl,
	projectId,
	envKey,
	authFile,
}: ResolveOptions): string | undefined {
	if (envKey) {
		return envKey;
	}
	if (!authFile) {
		return undefined;
	}
	let store: TolgeeAuthStore;
	try {
		store = JSON.parse(authFile) as TolgeeAuthStore;
	} catch {
		return undefined;
	}
	const entry = store[new URL(apiUrl).host] ?? store["app.tolgee.io"];
	return entry?.user?.token ?? entry?.projects?.[String(projectId)]?.token;
}

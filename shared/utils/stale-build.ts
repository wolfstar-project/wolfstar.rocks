/**
 * Decisions behind recovering a tab that was left on an older build.
 *
 * Kept free of Nuxt/Vue imports so the plugin that acts on them stays thin and
 * the branching is unit-testable without an app.
 */

/** Why the tab thinks it runs on a build the server no longer serves. */
export type StaleBuildReason =
	/** A script chunk of the build was not found (`vite:preloadError`, a section's import). */
	| "chunk"
	/** The server answered an `/api/**` call with its 409 for outdated clients. */
	| "api"
	/** The tab came back to the foreground after a long absence on an outdated build. */
	| "return";

/** `useState` key that is true while the stale-build toast asks the person to reload. */
export const STALE_BUILD_ASKING_STATE = "stale-build:asking";

/** `sessionStorage` key holding when the tab last reloaded itself to recover. */
export const STALE_RELOAD_STORAGE_KEY = "wolfstar:stale-build-reload";

/**
 * A reload that did not clear the problem (a service worker serving the old
 * build again, a deployment half-propagated) must not turn into a reload loop:
 * within this window the tab asks the person instead.
 */
export const STALE_RELOAD_COOLDOWN_MS = 60_000;

/**
 * How long the tab has to stay hidden before coming back to it counts as a
 * return after a long absence. A short switch to another window keeps whatever
 * the person was doing; this long, they are in front of a page that has aged.
 */
export const LONG_ABSENCE_MS = 5 * 60_000;

/** True when a tab hidden since `hiddenAt` has been away long enough to reload quietly. */
export function isLongAbsence(hiddenAt: number | undefined, now: number): boolean {
	return hiddenAt !== undefined && now - hiddenAt >= LONG_ABSENCE_MS;
}

/** True when `reloadedAt` (the stored timestamp, raw) is too recent for another reload. */
export function isWithinReloadCooldown(reloadedAt: string | null, now: number): boolean {
	if (reloadedAt === null) return false;
	const at = Number(reloadedAt);
	// A value that is not a time, or one from the future, must not block recovery forever.
	if (!Number.isFinite(at) || at > now) return false;
	return now - at < STALE_RELOAD_COOLDOWN_MS;
}

/**
 * True when the person has work a reload would drop: staged settings changes
 * (`guild:settings:changes`, one entry per server) or a policy card being edited
 * (`app:antinuke:dirty-policy-cards`).
 */
export function hasUnsavedEdits(
	stagedChanges: Record<string, object | undefined> | undefined,
	dirtyPolicyCards: readonly string[] | undefined,
): boolean {
	if ((dirtyPolicyCards?.length ?? 0) > 0) return true;
	return Object.values(stagedChanges ?? {}).some(
		(changes) => changes !== undefined && Object.keys(changes).length > 0,
	);
}

const CHUNK_LOAD_FAILURE =
	/Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Loading chunk [\w-]+ failed|ChunkLoadError/i;

/**
 * True when an error is the browser failing to load a script chunk of the build.
 *
 * Chrome, Firefox and Safari word it differently, and a rejected `import()` is a
 * plain `TypeError` with nothing else to tell it from a bug of ours.
 */
export function isChunkLoadError(error: unknown): boolean {
	if (typeof error === "string") return CHUNK_LOAD_FAILURE.test(error);
	if (typeof error !== "object" || error === null) return false;
	const { message, name } = error as { message?: unknown; name?: unknown };
	return (
		(typeof message === "string" && CHUNK_LOAD_FAILURE.test(message)) ||
		(typeof name === "string" && CHUNK_LOAD_FAILURE.test(name))
	);
}

/** The part of an element `hasOpenEditor()` reads; this project has no DOM lib in `shared/`. */
export interface EditorProbeElement {
	readonly isContentEditable?: boolean;
	readonly tagName: string;
	readonly textContent?: string | null;
	readonly type?: string;
	readonly value?: string;
}

/** The part of `document` `hasOpenEditor()` reads. */
export interface EditorProbeDocument {
	readonly activeElement: EditorProbeElement | null;
	querySelector: (selectors: string) => unknown;
}

/**
 * True when the page shows something a person may be in the middle of: an open
 * dialog, or a text field with focus that holds a value. Several editors (the
 * automod rule editor, the verification stages, the verification rules, the command
 * rule editor) keep a draft of their own until their Save, outside the staged
 * settings `hasUnsavedEdits()` reads, and a reload would drop it.
 */
export function hasOpenEditor(doc: EditorProbeDocument): boolean {
	if (doc.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]') !== null)
		return true;
	const active = doc.activeElement;
	if (!active) return false;
	if (
		active.tagName === "TEXTAREA" ||
		(active.tagName === "INPUT" && active.type !== "checkbox")
	) {
		return (active.value ?? "") !== "";
	}
	return active.isContentEditable === true && (active.textContent ?? "") !== "";
}

import type { GatedSettingKey } from "#shared/utils/experiments";
import { GATED_SETTING_EXPERIMENTS, isGatedSetting } from "#shared/utils/experiments";
import { ExperimentClient } from "@wolfstar/experiments";
import { createError } from "evlog";
import { useRuntimeConfig } from "nuxt/server";

/** The id Ring knows WolfStar by: it scopes the snapshot and maps the token. */
const RING_BOT_ID = "wolfstar";
/** How long a snapshot is used before Ring is asked again. */
const SNAPSHOT_MAX_AGE_MS = 60_000;
/** How long to wait before asking again after a read that failed, so a Ring that is down costs one wait per interval, not one per request. */
const RETRY_AFTER_FAILURE_MS = 10_000;
/** A snapshot older than this is no longer trusted: an experiment taken down in Ring must not stay on for hours of outage. */
const SNAPSHOT_MAX_STALE_MS = 10 * 60_000;
const SNAPSHOT_PATH = "/experiments/snapshot";

interface Reader {
	client: ExperimentClient;
	key: string;
	/** When Ring was last asked, whatever the answer. */
	readAt: number;
	/** When Ring last answered, whether with a snapshot or with "not modified". */
	succeededAt: number;
	/** How many reads failed so far: `refresh()` swallows an error and only tells `onError`. */
	failures: number;
}

// A snapshot is plain data, so an isolate may keep it between requests: no
// timer polls Ring (the client's own interval is never started), a request
// that finds it old reads it again.
let reader: Reader | undefined;

function readerFor(url: string, token: string): Reader {
	const key = `${url}\n${token}`;
	if (reader?.key !== key) {
		const created: Reader = {
			client: new ExperimentClient({
				url: new URL(SNAPSHOT_PATH, url).href,
				token,
				botId: RING_BOT_ID,
				onError: () => {
					created.failures += 1;
				},
			}),
			key,
			readAt: 0,
			succeededAt: 0,
			failures: 0,
		};
		reader = created;
	}
	return reader;
}

/**
 * The snapshot of Ring's experiments, read again when it is older than a
 * minute. `null` without `NUXT_RING_API_URL` and `NUXT_RING_API_TOKEN`, and
 * when Ring has not answered for ten minutes: a read that fails keeps the last
 * snapshot for that long, and until one succeeds nothing is eligible.
 */
async function readExperiments(): Promise<ExperimentClient | null> {
	const { ringApiToken, ringApiUrl } = useRuntimeConfig();
	if (!ringApiUrl || !ringApiToken) return null;

	const current = readerFor(ringApiUrl, ringApiToken);
	const now = Date.now();
	const failing = current.succeededAt < current.readAt;
	const wait = failing ? RETRY_AFTER_FAILURE_MS : SNAPSHOT_MAX_AGE_MS;
	if (now - current.readAt >= wait) {
		current.readAt = now;
		const failuresBefore = current.failures;
		// `refresh()` answers `false` for a snapshot that did not change as well as
		// for a failed read, so only `onError` tells the two apart.
		await current.client.refresh();
		if (current.failures === failuresBefore) current.succeededAt = Date.now();
	}

	const stale = Date.now() - current.succeededAt >= SNAPSHOT_MAX_STALE_MS;
	return current.client.loaded && !stale ? current.client : null;
}

/**
 * The gated settings a server may use. None when Ring is not set up, has not
 * answered yet, or does not know the experiment: the feature stays off, as it
 * does in the bot.
 */
export async function eligibleSettings(guildId: string): Promise<GatedSettingKey[]> {
	const experiments = await readExperiments();
	if (experiments === null) return [];

	return (Object.keys(GATED_SETTING_EXPERIMENTS) as GatedSettingKey[]).filter((setting) =>
		experiments.isEligible(GATED_SETTING_EXPERIMENTS[setting], "guild", guildId),
	);
}

/** The gated settings a change would turn on, which a reset or turning off never does. */
export function gatedSettingsTurnedOn(changes: Record<string, unknown>): GatedSettingKey[] {
	return Object.entries(changes).flatMap(([key, value]) =>
		isGatedSetting(key) && value === true ? [key] : [],
	);
}

/**
 * Refuses a change that turns on a setting of an experiment the server is not
 * in. Turning one off, or resetting it, is always allowed.
 */
export async function assertExperimentsEligible(
	guildId: string,
	changes: Record<string, unknown>,
): Promise<void> {
	const requested = gatedSettingsTurnedOn(changes);
	if (requested.length === 0) return;

	const eligible = new Set(await eligibleSettings(guildId));
	const refused = requested.filter((setting) => !eligible.has(setting));
	if (refused.length === 0) return;

	throw createError({
		message: "This setting is not available for the server",
		status: 403,
		why: `The experiment behind ${refused.join(", ")} is not on for guild ${guildId}`,
		fix: "Leave the setting off until the experiment reaches the server",
	});
}

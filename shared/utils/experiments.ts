/**
 * The experiments of Ring that gate a setting of WolfStar, by the setting they
 * gate. Ring decides which servers an experiment is on for: the dashboard offers
 * the setting only to those, and the bot uses it only for those, whatever the
 * setting holds. Keys are `{YYYYMMDD}-wolfstar-{category}-{name}`, as Ring made
 * them, so a key Ring does not have is an experiment that is off for everyone.
 * The bot keeps the same keys in `ExperimentKeys` (wolfstar-project/wolfstar,
 * `src/lib/utilities/experiments.ts`).
 */
export const GATED_SETTING_EXPERIMENTS = {
	logsComponentsLayout: "20261203-wolfstar-logs-components-layout",
} as const;

export type GatedSettingKey = keyof typeof GATED_SETTING_EXPERIMENTS;

export function isGatedSetting(key: string): key is GatedSettingKey {
	return Object.hasOwn(GATED_SETTING_EXPERIMENTS, key);
}

/** The answer of `GET /api/guilds/:guild/experiments`. */
export interface GuildExperimentsResponse {
	/** The gated settings the server may use. */
	settings: GatedSettingKey[];
}

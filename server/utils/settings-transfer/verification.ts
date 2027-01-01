/** The switches of the two modules the verification took the place of. */
const Switches = ["join-guard.enabled", "onboarding.enabled"] as const;

/** The settings of the Join Guard the verification kept, by the last part of their name. */
const KeptJoinGuardSettings = [
	"direct-message",
	"direct-message-content",
	"minimum-trust",
	"captcha",
	"connections",
	"shared-bans",
] as const;

/**
 * Renames the settings of the Join Guard and of the Onboarding that a file
 * exported before they became the verification holds. A setting the file also
 * has under its name of today keeps that value.
 *
 * @remarks Mirrors `upgradeVerificationSettings()` in the bot.
 * @param section The settings of the file, by name.
 */
export function upgradeVerificationSettings<Value>(
	section: Readonly<Record<string, Value>>,
): Record<string, Value | boolean> {
	const upgraded: Record<string, Value | boolean> = { ...section };
	if (!Object.hasOwn(section, "verification.enabled")) {
		upgradeSwitches(section, upgraded);
	}
	for (const name of Switches) {
		delete upgraded[name];
	}

	for (const name of KeptJoinGuardSettings) {
		const old = `join-guard.${name}`;
		// What a file holds was parsed as JSON, which has no `undefined`:
		const value = section[old];
		if (value === undefined) {
			continue;
		}

		const target = `verification.${name}`;
		if (!Object.hasOwn(section, target)) {
			upgraded[target] = value;
		}
		delete upgraded[old];
	}
	return upgraded;
}

/**
 * Writes whether the verification is on from what an old file says of the two
 * modules, as the migration does: on when either module was, and when the
 * Anti-Raid sent members to the checkpoint with the Join Guard off. It is off
 * only when the file says both were, since a file of before the Onboarding
 * knows nothing of it. A value that is no boolean is written as it is, for the
 * checks of the import to report.
 */
function upgradeSwitches<Value>(
	section: Readonly<Record<string, Value>>,
	upgraded: Record<string, Value | boolean>,
): void {
	const values = Switches.flatMap((name) =>
		Object.hasOwn(section, name) ? [section[name]] : [],
	);
	const invalid = values.find((value) => typeof value !== "boolean");
	const raidCheckpoint =
		section["anti-raid.enabled"] === true && section["join-guard.checkpoint"] === true;

	if (invalid !== undefined) {
		upgraded["verification.enabled"] = invalid;
	} else if (values.some((value) => value === true) || raidCheckpoint) {
		upgraded["verification.enabled"] = true;
	} else if (values.length === Switches.length) {
		upgraded["verification.enabled"] = false;
	}
}

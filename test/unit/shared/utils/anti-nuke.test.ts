import {
	ANTI_NUKE_CATEGORIES,
	ANTI_NUKE_THRESHOLD,
	DEFAULT_ANTI_NUKE_POLICIES,
	getAntiNukeWriteDenial,
	parseAntiNukePolicyData,
	readAntiNukeIncidentEntries,
	resolveAntiNukeAccess,
	resolveAntiNukePolicies,
} from "#shared/utils/anti-nuke";
import { describe, expect, it } from "vitest";

const OWNER = "100000000000000001";
const IMMUNE = "100000000000000002";
const ADMIN = "100000000000000003";

const settings = { antiNukeImmuneUsers: [IMMUNE] };

describe("getAntiNukeWriteDenial", () => {
	it("lets the owner change anything of the Anti-Nuke", () => {
		expect(getAntiNukeWriteDenial(["antiNukeEnabled"], settings, OWNER, OWNER)).toBeNull();
		expect(getAntiNukeWriteDenial(["antiNukeImmuneUsers"], settings, OWNER, OWNER)).toBeNull();
		expect(getAntiNukeWriteDenial(["antiNukeImmuneRoles"], settings, OWNER, OWNER)).toBeNull();
	});

	it("lets an immune user change the settings and the policies", () => {
		expect(getAntiNukeWriteDenial(["antiNukeLogChannel"], settings, OWNER, IMMUNE)).toBeNull();
		expect(getAntiNukeWriteDenial(["antiNukePolicies"], settings, OWNER, IMMUNE)).toBeNull();
	});

	it("refuses an administrator who is not immune, whatever the key", () => {
		expect(getAntiNukeWriteDenial(["antiNukeEnabled"], settings, OWNER, ADMIN)).toBe(
			"notTrusted",
		);
		expect(getAntiNukeWriteDenial(["antiNukePolicies"], settings, OWNER, ADMIN)).toBe(
			"notTrusted",
		);
		expect(getAntiNukeWriteDenial(["antiNukeImmuneUsers"], settings, OWNER, ADMIN)).toBe(
			"notTrusted",
		);
	});

	it("refuses an immune user who changes who is immune", () => {
		expect(getAntiNukeWriteDenial(["antiNukeImmuneUsers"], settings, OWNER, IMMUNE)).toBe(
			"ownerOnly",
		);
		expect(
			getAntiNukeWriteDenial(
				["antiNukeEnabled", "antiNukeImmuneRoles"],
				settings,
				OWNER,
				IMMUNE,
			),
		).toBe("ownerOnly");
	});

	it("does not look at a write that touches no key of the Anti-Nuke", () => {
		expect(getAntiNukeWriteDenial(["modulesAutomod"], settings, OWNER, ADMIN)).toBeNull();
	});

	it("refuses everyone but the owner while the server has no known owner", () => {
		expect(
			getAntiNukeWriteDenial(["antiNukeEnabled"], { antiNukeImmuneUsers: [] }, null, ADMIN),
		).toBe("notTrusted");
	});
});

describe("resolveAntiNukeAccess", () => {
	it("shows the owner every control", () => {
		expect(resolveAntiNukeAccess(settings, OWNER, OWNER)).toEqual({
			canEdit: true,
			canEditImmune: true,
			reason: null,
		});
	});

	it("shows an immune user everything but the immune lists", () => {
		expect(resolveAntiNukeAccess(settings, OWNER, IMMUNE)).toEqual({
			canEdit: true,
			canEditImmune: false,
			reason: null,
		});
	});

	it("shows an administrator no control, with the reason", () => {
		expect(resolveAntiNukeAccess(settings, OWNER, ADMIN)).toEqual({
			canEdit: false,
			canEditImmune: false,
			reason: "notTrusted",
		});
	});

	it("shows no control before the account is known", () => {
		expect(resolveAntiNukeAccess(settings, OWNER, undefined).canEdit).toBe(false);
	});
});

describe("resolveAntiNukePolicies", () => {
	it("answers every category, in the bot's order, with the default for one that has no row", () => {
		const policies = resolveAntiNukePolicies([]);

		expect(policies.map((policy) => policy.category)).toEqual([...ANTI_NUKE_CATEGORIES]);
		expect(policies.every((policy) => policy.isDefault)).toBe(true);
		expect(policies[0]).toMatchObject(DEFAULT_ANTI_NUKE_POLICIES.Channels);
	});

	it("marks a category with a row as set, and keeps its values", () => {
		const row = { ...DEFAULT_ANTI_NUKE_POLICIES.Roles, threshold: 7 };
		const policies = resolveAntiNukePolicies([row]);

		expect(policies.find((policy) => policy.category === "Roles")).toMatchObject({
			isDefault: false,
			threshold: 7,
		});
		expect(policies.filter((policy) => policy.isDefault)).toHaveLength(
			ANTI_NUKE_CATEGORIES.length - 1,
		);
	});
});

describe("parseAntiNukePolicyData", () => {
	const valid = {
		duration: 3600,
		enabled: true,
		punishment: "Timeout",
		threshold: 5,
		window: 60,
	};

	it("takes a policy in range", () => {
		expect(parseAntiNukePolicyData(valid)).toEqual({ data: valid });
	});

	it("refuses a threshold outside the bot's limits", () => {
		for (const threshold of [0, ANTI_NUKE_THRESHOLD.maximum + 1, 1.5, "5"]) {
			expect(parseAntiNukePolicyData({ ...valid, threshold }).errors).toHaveLength(1);
		}
	});

	it("refuses an unknown punishment", () => {
		expect(parseAntiNukePolicyData({ ...valid, punishment: "Exile" }).errors).toHaveLength(1);
	});

	it("takes a punishment that is no timeout with no duration", () => {
		expect(parseAntiNukePolicyData({ ...valid, duration: null, punishment: "Ban" })).toEqual({
			data: { ...valid, duration: null, punishment: "Ban" },
		});
	});

	it("refuses a duration on a punishment that is no timeout", () => {
		expect(parseAntiNukePolicyData({ ...valid, punishment: "Ban" }).errors).toEqual([
			"duration: Only a Timeout has a duration.",
		]);
	});

	it("refuses a timeout without a duration, or one too short", () => {
		expect(parseAntiNukePolicyData({ ...valid, duration: null }).errors).toHaveLength(1);
		expect(parseAntiNukePolicyData({ ...valid, duration: 10 }).errors).toHaveLength(1);
	});

	it("refuses what is not an object", () => {
		expect(parseAntiNukePolicyData(null).errors?.length).toBeGreaterThan(0);
		expect(parseAntiNukePolicyData("policy").errors?.length).toBeGreaterThan(0);
	});
});

describe("readAntiNukeIncidentEntries", () => {
	it("keeps the entries the bot writes, as text", () => {
		const entries = readAntiNukeIncidentEntries([
			{
				action: 12,
				at: 1_700_000_000_000,
				id: "1",
				targetId: "100000000000000009",
				targetName: "<b>#general</b>",
			},
		]);

		expect(entries).toEqual([
			{
				action: 12,
				at: 1_700_000_000_000,
				id: "1",
				targetId: "100000000000000009",
				targetName: "<b>#general</b>",
			},
		]);
	});

	it("drops an entry that is not what the bot writes, and a target that is no snowflake", () => {
		const entries = readAntiNukeIncidentEntries([
			null,
			"text",
			{ action: "12", at: 1, id: "1" },
			{ action: 12, at: 1, id: "2", targetId: "not-an-id", targetName: 5 },
		]);

		expect(entries).toEqual([{ action: 12, at: 1, id: "2", targetId: null, targetName: null }]);
	});

	it("reads a column that is no array as no entries", () => {
		expect(readAntiNukeIncidentEntries({ id: "1" })).toEqual([]);
	});
});

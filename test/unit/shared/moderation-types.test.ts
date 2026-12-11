import {
	decodeModerationMetadata,
	decodeModerationRecord,
	MODERATION_CASE_SOURCES,
	MODERATION_CASE_STATUSES,
	MODERATION_CASE_TYPES,
	MODERATION_TYPE_CODE,
	MODERATION_TYPE_ENCODED_MARKER,
	moderationCaseStatus,
	moderationRecordFilter,
	moderationTypeFromCode,
} from "#shared/types/moderation-types";
import { describe, expect, it } from "vitest";

// The bot's `encodeModerationRecordMetadata(type, metadata)`.
function encode(type: (typeof MODERATION_CASE_TYPES)[number], flags = 0) {
	return MODERATION_TYPE_ENCODED_MARKER | (MODERATION_CASE_TYPES.indexOf(type) << 8) | flags;
}

describe("moderationTypeFromCode", () => {
	it("keeps the numbers V6 stored", () => {
		expect(moderationTypeFromCode(1)).toBe("Warning");
		expect(moderationTypeFromCode(2)).toBe("Mute");
		expect(moderationTypeFromCode(5)).toBe("Ban");
		expect(moderationTypeFromCode(26)).toBe("Timeout");
	});

	it("returns null for a code no type uses", () => {
		expect(moderationTypeFromCode(0)).toBeNull();
		expect(moderationTypeFromCode(999)).toBeNull();
	});

	it("assigns every case type a distinct code", () => {
		const codes = MODERATION_CASE_TYPES.map((type) => MODERATION_TYPE_CODE[type]);
		expect(new Set(codes).size).toBe(codes.length);
	});
});

describe("decodeModerationMetadata", () => {
	it("reads the bot's flags", () => {
		expect(decodeModerationMetadata(0)).toStrictEqual({
			archived: false,
			completed: false,
			temporary: false,
			undo: false,
			native: false,
		});
		expect(decodeModerationMetadata(1 << 0).undo).toBe(true);
		expect(decodeModerationMetadata(1 << 1).temporary).toBe(true);
		expect(decodeModerationMetadata(1 << 2).temporary).toBe(true);
		expect(decodeModerationMetadata(1 << 3).archived).toBe(true);
		expect(decodeModerationMetadata(1 << 4).completed).toBe(true);
		expect(decodeModerationMetadata(1 << 5).native).toBe(true);
	});
});

describe("decodeModerationRecord", () => {
	it("reads the encoded type rather than the closest action", () => {
		expect(decodeModerationRecord("AddRole", encode("Mute")).type).toBe("Mute");
		expect(decodeModerationRecord("AddRole", encode("RestrictedEmbed")).type).toBe(
			"RestrictedEmbed",
		);
		expect(decodeModerationRecord("Kick", encode("VoiceKick")).type).toBe("VoiceKick");
		expect(decodeModerationRecord("AddRole", encode("RoleAdd")).type).toBe("RoleAdd");
	});

	it("reads the flags next to the encoded type", () => {
		const decoded = decodeModerationRecord("RemoveRole", encode("Mute", 0b11));
		expect(decoded).toStrictEqual({
			metadata: {
				archived: false,
				completed: false,
				temporary: true,
				undo: true,
				native: false,
			},
			type: "Mute",
		});
	});

	it("falls back to the action on a row written without the marker", () => {
		expect(decodeModerationRecord("AddWarning", 0).type).toBe("Warning");
		expect(decodeModerationRecord("Unban", 0)).toStrictEqual({
			metadata: {
				archived: false,
				completed: false,
				temporary: false,
				undo: true,
				native: false,
			},
			type: "Ban",
		});
	});

	it("reports a type number the dashboard does not know", () => {
		expect(
			decodeModerationRecord("Kick", MODERATION_TYPE_ENCODED_MARKER | (200 << 8)).type,
		).toBe("Unknown");
	});
});

describe("moderationRecordFilter", () => {
	it("selects a type that shares its action with others by its encoded values only", () => {
		const { encodedMetadata, legacy } = moderationRecordFilter("Mute");
		expect(legacy).toStrictEqual([]);
		expect(encodedMetadata).toContain(encode("Mute"));
		expect(encodedMetadata).toContain(encode("Mute", 0b11111));
		expect(encodedMetadata).not.toContain(encode("RoleAdd"));
	});

	it("also selects unmarked rows through the actions that imply the type", () => {
		expect(moderationRecordFilter("Warning").legacy.map(({ action }) => action)).toStrictEqual([
			"AddWarning",
			"RemoveWarning",
		]);
		expect(moderationRecordFilter("RoleAdd").legacy.map(({ action }) => action)).toStrictEqual([
			"AddRole",
		]);
	});

	it("round-trips every case type", () => {
		for (const type of MODERATION_CASE_TYPES) {
			for (const metadata of moderationRecordFilter(type).encodedMetadata) {
				expect(decodeModerationRecord("Kick", metadata).type).toBe(type);
			}
		}
	});
});

// The bot's `TypeMetadata` flags.
const UNDO = 1 << 0;
const TEMPORARY = 1 << 1;
const ARCHIVED = 1 << 3;
const COMPLETED = 1 << 4;
const NATIVE = 1 << 5;

describe("moderationCaseStatus", () => {
	const status = (type: (typeof MODERATION_CASE_TYPES)[number], flags: number) =>
		moderationCaseStatus(type, decodeModerationMetadata(flags));

	it("reads a case that is neither archived nor completed as open", () => {
		expect(status("Ban", 0)).toBe("open");
		expect(status("Mute", TEMPORARY)).toBe("open");
		expect(status("Warning", 0)).toBe("open");
		expect(status("Timeout", TEMPORARY)).toBe("open");
	});

	it("reads the completed flag", () => {
		expect(status("Ban", COMPLETED)).toBe("completed");
		expect(status("Mute", COMPLETED | TEMPORARY)).toBe("completed");
	});

	// An unban, an unmute or a lifted timeout has nothing left to run.
	it("reads an undo as completed", () => {
		for (const type of ["Ban", "Mute", "Timeout", "Warning", "VoiceMute"] as const) {
			expect(status(type, UNDO)).toBe("completed");
		}
	});

	it("reads an action that happens once as completed, unless it has a duration", () => {
		for (const type of [
			"Kick",
			"Softban",
			"VoiceKick",
			"SetNickname",
			"RoleAdd",
			"RoleRemove",
		] as const) {
			expect(status(type, 0)).toBe("completed");
			expect(status(type, TEMPORARY)).toBe("open");
		}
	});

	it("keeps a punishment given without a duration open", () => {
		for (const type of ["Ban", "Mute", "VoiceMute", "Warning", "RestrictedEmbed"] as const) {
			expect(status(type, 0)).toBe("open");
		}
	});

	// `/case archive` sets the flag on any case, a completed one included.
	it("puts archived before completed", () => {
		expect(status("Ban", ARCHIVED)).toBe("archived");
		expect(status("Ban", ARCHIVED | COMPLETED)).toBe("archived");
		expect(status("Kick", ARCHIVED)).toBe("archived");
	});

	it("names the states the query string accepts", () => {
		expect(MODERATION_CASE_STATUSES).toStrictEqual(["open", "completed", "archived"]);
	});
});

describe("moderationRecordFilter with a status", () => {
	it("selects every type in the state when no type is asked for", () => {
		const { encodedMetadata, legacy } = moderationRecordFilter(undefined, "archived");

		expect(encodedMetadata).toContain(encode("Ban", ARCHIVED));
		expect(encodedMetadata).toContain(encode("Timeout", ARCHIVED | COMPLETED));
		expect(encodedMetadata).not.toContain(encode("Ban", COMPLETED));
		const ban = legacy.find(({ action }) => action === "Ban");
		expect(ban?.metadata).toContain(ARCHIVED | TEMPORARY);
		expect(ban?.metadata).not.toContain(0);
	});

	it("selects one type in one state", () => {
		const { encodedMetadata, legacy } = moderationRecordFilter("Warning", "open");

		expect(encodedMetadata).toContain(encode("Warning"));
		expect(encodedMetadata).toContain(encode("Warning", TEMPORARY));
		// An undo is completed, so a removed warning is not an open one.
		expect(encodedMetadata).not.toContain(encode("Warning", UNDO));
		expect(encodedMetadata).not.toContain(encode("Warning", COMPLETED));
		expect(encodedMetadata).not.toContain(encode("Ban"));
		// An unmarked row only is an undo through its action.
		const add = legacy.find(({ action }) => action === "AddWarning");
		const remove = legacy.find(({ action }) => action === "RemoveWarning");
		expect(add?.metadata).toContain(0);
		expect(add?.metadata).not.toContain(COMPLETED);
		expect(remove).toBeUndefined();
	});

	it("leaves a type that happens once out of the open cases", () => {
		const open = moderationRecordFilter("Kick", "open").encodedMetadata;
		expect(open).not.toContain(encode("Kick"));
		expect(open).toContain(encode("Kick", TEMPORARY));
		expect(moderationRecordFilter("Kick", "completed").encodedMetadata).toContain(
			encode("Kick"),
		);
	});

	it("leaves any value below the marker when no state is asked for", () => {
		expect(moderationRecordFilter("Ban").legacy).toStrictEqual([
			{ action: "Ban", metadata: null },
			{ action: "Unban", metadata: null },
		]);
	});

	// Every value it selects decodes to the type and the state it was asked for.
	it("round-trips every type and state", () => {
		for (const status of MODERATION_CASE_STATUSES) {
			const { encodedMetadata, legacy } = moderationRecordFilter(undefined, status);
			for (const metadata of encodedMetadata) {
				const { type, metadata: flags } = decodeModerationRecord("Kick", metadata);
				expect(type).not.toBe("Unknown");
				expect(moderationCaseStatus(type, flags)).toBe(status);
			}
			for (const { action, metadata: stored } of legacy) {
				for (const metadata of stored ?? []) {
					const { type, metadata: flags } = decodeModerationRecord(action, metadata);
					expect(moderationCaseStatus(type, flags)).toBe(status);
				}
			}
		}
	});

	// The three states split the cases: no value is in two of them, none is in none.
	it("partitions every encoded value", () => {
		const all = moderationRecordFilter(undefined).encodedMetadata;
		const split = MODERATION_CASE_STATUSES.flatMap(
			(status) => moderationRecordFilter(undefined, status).encodedMetadata,
		);
		expect(split.toSorted((a, b) => a - b)).toStrictEqual(all.toSorted((a, b) => a - b));
	});
});

describe("a case applied by hand in Discord", () => {
	it("reads the flag on a ban, an unban and a timeout the bot recorded", () => {
		expect(decodeModerationRecord("Ban", encode("Ban", NATIVE)).metadata.native).toBe(true);
		expect(
			decodeModerationRecord("Unban", encode("Ban", UNDO | NATIVE)).metadata,
		).toMatchObject({ native: true, undo: true });
		expect(
			decodeModerationRecord("Timeout", encode("Timeout", TEMPORARY | NATIVE)).metadata,
		).toMatchObject({ native: true, temporary: true });
		expect(decodeModerationRecord("Ban", encode("Ban")).metadata.native).toBe(false);
	});

	it("does not change the state of the case", () => {
		expect(moderationCaseStatus("Ban", decodeModerationMetadata(NATIVE))).toBe("open");
		expect(moderationCaseStatus("Kick", decodeModerationMetadata(NATIVE))).toBe("completed");
		expect(moderationCaseStatus("Ban", decodeModerationMetadata(NATIVE | ARCHIVED))).toBe(
			"archived",
		);
	});

	it("keeps those cases in a state filter, whatever the source", () => {
		const open = moderationRecordFilter("Ban", "open").encodedMetadata;
		expect(open).toContain(encode("Ban", NATIVE));
		expect(open).toContain(encode("Ban"));
		const archived = moderationRecordFilter("Ban", "archived").encodedMetadata;
		expect(archived).toContain(encode("Ban", NATIVE | ARCHIVED));
	});

	it("selects only the cases applied by hand, with no unmarked row", () => {
		const { encodedMetadata, legacy } = moderationRecordFilter(undefined, undefined, "discord");
		expect(legacy).toStrictEqual([]);
		expect(encodedMetadata).toContain(encode("Ban", NATIVE));
		expect(encodedMetadata).toContain(encode("Timeout", TEMPORARY | NATIVE | ARCHIVED));
		expect(encodedMetadata).not.toContain(encode("Ban"));
		for (const metadata of encodedMetadata) {
			expect(decodeModerationRecord("Kick", metadata).metadata.native).toBe(true);
		}
	});

	it("selects the cases WolfStar applied, the unmarked rows included", () => {
		const { encodedMetadata, legacy } = moderationRecordFilter("Ban", "open", "bot");
		expect(encodedMetadata).toContain(encode("Ban"));
		expect(encodedMetadata).not.toContain(encode("Ban", NATIVE));
		expect(legacy.map(({ action }) => action)).toStrictEqual(["Ban"]);
	});

	it("splits the cases by source: no value is in both, none is in neither", () => {
		const everything = moderationRecordFilter(undefined).encodedMetadata;
		const hand = moderationRecordFilter(undefined, undefined, "discord").encodedMetadata;
		const bot = moderationRecordFilter(undefined, undefined, "bot").encodedMetadata;
		expect(hand.filter((value) => bot.includes(value))).toStrictEqual([]);
		expect([...hand, ...bot].toSorted((a, b) => a - b)).toStrictEqual(
			everything.toSorted((a, b) => a - b),
		);
	});

	it("names the sources the query string accepts", () => {
		expect(MODERATION_CASE_SOURCES).toStrictEqual(["discord", "bot"]);
	});
});

import type { ModerationCaseChange } from "#shared/types/moderation-log";
import { changesForReader, staffNoteForReader } from "#server/utils/moderation/case-detail";
import { describe, expect, it, vi } from "vitest";

vi.mock("#server/database/prisma", () => ({ db: {} }));
vi.mock("#server/utils/audit/resolve-members", () => ({ resolveGuildMembers: vi.fn() }));
vi.mock("#server/utils/moderation/cases", () => ({
	fetchCasesData: vi.fn(),
	mapModerationRow: vi.fn(),
}));
vi.mock("#server/utils/shared", () => ({ useApi: vi.fn() }));

const note: ModerationCaseChange = { field: "staffNote", before: "a", after: "b" };
const reason: ModerationCaseChange = { field: "reason", before: "x", after: "y" };

describe("changesForReader", () => {
	it("gives a moderator every change", () => {
		expect(changesForReader([reason, note], true)).toStrictEqual([reason, note]);
	});

	it("takes the note out of an edit that changed it and something else", () => {
		expect(changesForReader([reason, note], false)).toStrictEqual([reason]);
	});

	it("drops an edit that only changed the note", () => {
		expect(changesForReader([note], false)).toBeNull();
	});

	it("keeps an edit that has no changes at all", () => {
		expect(changesForReader([], false)).toStrictEqual([]);
	});
});

describe("staffNoteForReader", () => {
	it("shows the note to a moderator and hides it from anyone else", () => {
		expect(staffNoteForReader("seen twice", true)).toBe("seen twice");
		expect(staffNoteForReader("seen twice", false)).toBeNull();
		expect(staffNoteForReader(undefined, true)).toBeNull();
	});
});

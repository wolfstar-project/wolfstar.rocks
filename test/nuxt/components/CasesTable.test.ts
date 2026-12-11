import type { ModerationCaseDetail, ModerationLogEntry } from "#shared/types/moderation-log";
import type { GuildMemberFlags } from "discord-api-types/v10";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it, vi } from "vitest";
import { computed, nextTick, ref, toValue, type MaybeRefOrGetter } from "vue";
import CasesTable from "~/components/guild/cases/Table.vue";

const mockEntries = ref<ModerationLogEntry[]>([]);
const mockTotal = ref(0);
const mockStatus = ref<"idle" | "pending" | "success" | "error">("success");
const mockPatchEntries = vi.fn();
// The filters the table asks for, read back to check what a control sends.
let lastFilters: MaybeRefOrGetter<Record<string, unknown> | undefined> = undefined;

mockNuxtImport(
	"useModerationLog",
	() =>
		({ filters }: { filters?: MaybeRefOrGetter<Record<string, unknown> | undefined> }) => {
			lastFilters = filters;
			return {
				entries: computed(() => mockEntries.value),
				total: computed(() => mockTotal.value),
				status: mockStatus,
				refresh: vi.fn().mockResolvedValue(undefined),
				patchEntries: mockPatchEntries,
			};
		},
);

// What the dialog loads for the open case, which the tests set where they need it.
const mockDetail = ref<ModerationCaseDetail | null>(null);
const mockCaseStatus = ref<"idle" | "pending" | "success" | "error">("success");

mockNuxtImport("useModerationCase", () => () => ({
	detail: computed(() => mockDetail.value),
	refresh: vi.fn().mockResolvedValue(undefined),
	status: mockCaseStatus,
}));

// The calls a moderator's buttons make, which the tests answer.
const mockEdit = vi.fn();
const mockArchive = vi.fn();
const mockRemove = vi.fn();

mockNuxtImport("useModerationCaseActions", () => () => ({
	archive: mockArchive,
	edit: mockEdit,
	pending: ref(false),
	remove: mockRemove,
}));

describe("CasesTable", () => {
	it("renders properly with empty state", async () => {
		mockEntries.value = [];
		mockTotal.value = 0;
		mockStatus.value = "success";

		const component = await mountSuspended(CasesTable, {
			props: { guildId: "123456" },
		});

		expect(component.html()).toContain("No cases found");
	});

	it("renders entries and ensures badge uses semantic colors, not hex literals", async () => {
		const entries: ModerationLogEntry[] = [
			{
				id: "a1b2c3d4",
				caseNumber: 100,
				guildId: "123456789012345678",
				userId: "100000000000000001",
				targetMember: {
					user: {
						id: "100000000000000001",
						username: "TargetUser",
						discriminator: "0",
						global_name: "TargetUser",
						avatar: null,
					},
					roles: [],
					deaf: false,
					mute: false,
					joined_at: "",
					flags: 0 as GuildMemberFlags,
				},
				moderatorId: "200000000000000002",
				moderatorMember: {
					user: {
						id: "200000000000000002",
						username: "ModUser",
						discriminator: "0",
						global_name: "ModUser",
						avatar: null,
					},
					roles: [],
					deaf: false,
					mute: false,
					joined_at: "",
					flags: 0 as GuildMemberFlags,
				},
				typeCode: 1,
				typeName: "Ban",
				reason: "Spam",
				referenceId: null,
				duration: 0,
				metadata: {
					archived: false,
					completed: false,
					temporary: false,
					undo: false,
					native: false,
				},
				status: "open",
				extra: { kind: "roles", roleIds: ["300000000000000003"] },
				message: { channelId: "400000000000000004", messageId: "500000000000000005" },
				createdAt: "2026-05-15T12:00:00.000Z",
			},
		];

		mockEntries.value = entries;
		mockTotal.value = 1;
		mockStatus.value = "success";

		const component = await mountSuspended(CasesTable, {
			props: { guildId: "123456" },
		});

		expect(component.html()).toContain("100");
		expect(component.html()).toContain("TargetUser");
		expect(component.html()).toContain("Ban");

		// Ensure no hardcoded hex colors appear in inline style attributes (semantic tokens must be used)
		expect(component.html()).not.toMatch(/style="[^"]*#[0-9a-fA-F]{3,8}/);
	});

	// The same entries are laid out twice: a table from `md` up, cards below it.
	it("renders each case as a table row and as a card", async () => {
		const component = await mountSuspended(CasesTable);

		expect(component.findAll("table tbody tr")).toHaveLength(1);
		expect(component.findAll("ul > li")).toHaveLength(1);
		expect(component.get("ul > li").text()).toContain("by ModUser");
	});

	it("lays the table out in the design's columns", async () => {
		const component = await mountSuspended(CasesTable);

		expect(component.findAll("table thead th").map((cell) => cell.text())).toStrictEqual([
			"Case",
			"User",
			"Type",
			"Moderator",
			"Reason",
			"Date",
			"Status",
		]);
	});

	it("shows the ID of the member and of the moderator under their names", async () => {
		const component = await mountSuspended(CasesTable);
		const cells = component.findAll("table tbody td").map((cell) => cell.text());

		expect(cells.some((text) => text.includes("100000000000000001"))).toBe(true);
		expect(cells.some((text) => text.includes("200000000000000002"))).toBe(true);
	});

	it("names where each case stands", async () => {
		const component = await mountSuspended(CasesTable);
		const cells = component.findAll("table tbody td").map((cell) => cell.text());

		expect(cells).toContain("Open");
	});

	it("keeps the filters in a menu that opens from the toolbar", async () => {
		const component = await mountSuspended(CasesTable);
		const toggle = component
			.findAll("button")
			.find((button) => button.text().startsWith("Filters"));
		expect(toggle?.attributes("aria-expanded")).toBe("false");
		expect(component.find("#cases-filters").exists()).toBe(false);

		await toggle?.trigger("click");
		expect(toggle?.attributes("aria-expanded")).toBe("true");
		const panel = component.get("#cases-filters");
		expect(panel.text()).toContain("User ID");
		expect(panel.text()).toContain("Moderator ID");
		expect(panel.text()).toContain("Type");
		expect(panel.text()).toContain("Status");
		expect(panel.text()).toContain("Applied by");
		expect(toValue(lastFilters)?.["status"]).toBeUndefined();
		expect(toValue(lastFilters)?.["source"]).toBeUndefined();
	});

	it("filters by a member's ID once it is a whole ID, and drops the filter again", async () => {
		const component = await mountSuspended(CasesTable, { attachTo: document.body });
		await component
			.findAll("button")
			.find((button) => button.text().startsWith("Filters"))
			?.trigger("click");

		const [userField] = component.findAll<HTMLInputElement>("#cases-filters input");
		await userField?.setValue("1000");
		expect(toValue(lastFilters)?.["userId"]).toBeUndefined();
		expect(component.get("#cases-filters").text()).toContain("Enter a Discord ID");

		await userField?.setValue("100000000000000001");
		await nextTick();
		expect(toValue(lastFilters)?.["userId"]).toBe("100000000000000001");

		const chip = component.get('[aria-label="Remove filter Member: 100000000000000001"]');
		await chip.trigger("click");
		await nextTick();
		expect(toValue(lastFilters)?.["userId"]).toBeUndefined();

		component.unmount();
	});

	it("filters by the member a case is about, from the case", async () => {
		const component = await mountSuspended(CasesTable, { attachTo: document.body });
		await component.get("table tbody tr button").trigger("click");
		await vi.waitFor(() => {
			expect(document.querySelector('[role="dialog"]')).not.toBeNull();
		});

		const showCases = [
			...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
		].find((button) => button.textContent?.includes("Show this member's cases"));
		showCases?.click();
		await vi.waitFor(() => {
			expect(document.querySelector('[role="dialog"]')).toBeNull();
		});

		expect(toValue(lastFilters)?.["userId"]).toBe("100000000000000001");
		// The rows change under the filter, so focus lands on the filters it opened.
		await vi.waitFor(() => {
			expect(document.activeElement).toBe(component.get("#cases-filters input").element);
		});

		component.unmount();
	});

	it("asks the phone for its ordinary keyboard in the ID filters", async () => {
		const component = await mountSuspended(CasesTable);
		await component
			.findAll("button")
			.find((button) => button.text().startsWith("Filters"))
			?.trigger("click");

		const [userField, moderatorField] =
			component.findAll<HTMLInputElement>("#cases-filters input");
		expect(userField).toBeDefined();
		expect(moderatorField).toBeDefined();
		expect(userField?.attributes("inputmode")).toBeUndefined();
		expect(moderatorField?.attributes("inputmode")).toBeUndefined();
	});

	it("opens a case from anywhere on its card or row, not only its number", async () => {
		const component = await mountSuspended(CasesTable, { attachTo: document.body });

		await component.get("ul > li .logs-line:last-child").trigger("click");
		await vi.waitFor(() => {
			expect(document.querySelector('[role="dialog"]')).not.toBeNull();
		});
		expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Case 100");

		component.unmount();
	});

	it("opens a case from any cell of its table row, which stays out of the tab order", async () => {
		const component = await mountSuspended(CasesTable, { attachTo: document.body });
		const row = component.get("table tbody tr");
		expect(row.attributes("tabindex")).toBeUndefined();

		await row.findAll("td")[4]?.trigger("click");
		await vi.waitFor(() => {
			expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
		});
		expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Case 100");

		component.unmount();
	});

	it("opens a case from its number and gives focus back on close", async () => {
		const component = await mountSuspended(CasesTable, { attachTo: document.body });
		const rowButton = component.get<HTMLButtonElement>("table tbody tr button");
		expect(rowButton.attributes("aria-label")).toBe("Open case 100");
		expect(rowButton.attributes("aria-haspopup")).toBe("dialog");

		// The test viewport is narrow, where the cards show and the table is hidden.
		const opener = component.get<HTMLButtonElement>("ul > li button");
		expect(opener.attributes("aria-label")).toBe("Open case 100");
		opener.element.focus();
		await opener.trigger("click");
		await vi.waitFor(() => {
			expect(document.querySelector('[role="dialog"]')).not.toBeNull();
		});

		const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
		expect(dialog?.textContent).toContain("Case 100");
		expect(dialog?.textContent).toContain("Case ID");
		expect(dialog?.textContent).toContain("Spam");
		expect(dialog?.textContent).toContain("Permanent");
		expect(dialog?.textContent).toContain("Roles the member had");
		const link = dialog?.querySelector<HTMLAnchorElement>(
			'a[href="https://discord.com/channels/123456789012345678/400000000000000004/500000000000000005"]',
		);
		expect(link?.getAttribute("target")).toBe("_blank");
		// Named by its text (WCAG 2.5.3); the dialog's title gives the case.
		expect(link?.getAttribute("aria-label")).toBeNull();
		expect(link?.textContent).toContain("Open message in Discord");
		expect(link?.querySelector(".sr-only")?.textContent).toBe("(opens in new tab)");

		dialog?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		await vi.waitFor(() => {
			expect(document.querySelector('[role="dialog"]')).toBeNull();
		});
		await nextTick();
		expect(document.activeElement).toBe(opener.element);

		component.unmount();
	});

	it("shows the note, the proof, why it was closed and the history in the dialog", async () => {
		const [entry] = mockEntries.value;
		if (!entry) throw new Error("the test needs a case");
		mockDetail.value = {
			...entry,
			canEdit: false,
			closeReason: "Appeal accepted",
			closedAt: "2026-05-16T09:30:00.000Z",
			edits: [
				{
					changes: [
						{ field: "reason", before: "Spam", after: "Spam in #general" },
						{ field: "duration", before: null, after: "3600000" },
					],
					createdAt: "2026-05-15T13:00:00.000Z",
					id: "1",
					moderatorId: "200000000000000002",
					moderatorMember: entry.moderatorMember,
				},
			],
			proof: {
				contentType: "image/png",
				filename: "screenshot.png",
				message: { channelId: "600000000000000006", messageId: "700000000000000007" },
				url: "https://cdn.discordapp.com/attachments/1/2/screenshot.png",
			},
			staffNote: "Seen twice in a day",
		};

		const component = await mountSuspended(CasesTable, { attachTo: document.body });
		await component.get<HTMLButtonElement>("ul > li button").trigger("click");
		await vi.waitFor(() => {
			expect(document.querySelector('[role="dialog"]')).not.toBeNull();
		});

		const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
		expect(dialog?.textContent).toContain("Internal note");
		expect(dialog?.textContent).toContain("Seen twice in a day");
		expect(dialog?.textContent).toContain("Appeal accepted");
		expect(dialog?.querySelector("img.case-proof")?.getAttribute("src")).toBe(
			"https://cdn.discordapp.com/attachments/1/2/screenshot.png",
		);

		const history = [
			...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
		].find((button) => button.textContent?.includes("History"));
		history?.click();
		await vi.waitFor(() => {
			expect(dialog?.textContent).toContain("Spam in #general");
		});
		expect(dialog?.textContent).toContain("1h");
		expect(dialog?.textContent).toContain("Back to the case");

		mockDetail.value = null;
		component.unmount();
	});

	it("marks a case a moderator applied by hand in Discord, and no other", async () => {
		const [entry] = mockEntries.value;
		if (!entry) throw new Error("the test needs a case");
		const original = mockEntries.value;

		const plain = await mountSuspended(CasesTable);
		expect(plain.text()).not.toContain("Applied in Discord");
		plain.unmount();

		mockEntries.value = [{ ...entry, metadata: { ...entry.metadata, native: true } }];
		const marked = await mountSuspended(CasesTable);
		// Once in the table and once in the card below it.
		expect(marked.findAll(".case-native")).toHaveLength(2);
		expect(marked.get("table tbody tr").text()).toContain("Applied in Discord");
		marked.unmount();

		mockEntries.value = original;
	});

	it("names the target by handle", async () => {
		const component = await mountSuspended(CasesTable);
		const cells = component.findAll("table tbody td").map((cell) => cell.text());

		expect(cells).toContain("#100a1b2c3d4");
		expect(cells.some((text) => text.includes("@TargetUser"))).toBe(true);
	});

	it("shows the number of a case to open it, and its ID next to it", async () => {
		const component = await mountSuspended(CasesTable);
		const cell = component.get("table tbody td");

		expect(cell.get("button.case-open").text()).toBe("#100");
		expect(cell.get(".case-hash").text()).toBe("a1b2c3d4");
	});

	it("pages through the server's total", async () => {
		mockTotal.value = 25;
		const component = await mountSuspended(CasesTable);

		expect(component.text()).toContain("Showing 1 of 25 entries");
		// Two arrows around the position, as the design pages: no numbered buttons.
		expect(component.get(".logs-page-label:not(.hidden)").text()).toBe("1 / 3");
		const numbered = component
			.findAll("nav button")
			.filter((button) => /^\d+$/.test(button.text()));
		expect(numbered).toHaveLength(0);

		mockTotal.value = 1;
	});
	describe("changing a case", () => {
		function openDetail(patch: Partial<ModerationCaseDetail>) {
			const [entry] = mockEntries.value;
			if (!entry) throw new Error("the test needs a case");
			mockDetail.value = {
				...entry,
				canEdit: true,
				closeReason: null,
				closedAt: null,
				edits: [],
				proof: null,
				staffNote: "Seen twice",
				...patch,
			};
		}

		async function openDialog() {
			const component = await mountSuspended(CasesTable, { attachTo: document.body });
			await component.get<HTMLButtonElement>("ul > li button").trigger("click");
			await vi.waitFor(() => {
				expect(document.querySelector('[role="dialog"]')).not.toBeNull();
			});
			return component;
		}

		function dialogButton(label: string): HTMLButtonElement | undefined {
			return [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
				(button) => button.textContent?.trim() === label,
			);
		}

		function type(element: HTMLTextAreaElement | HTMLInputElement, value: string) {
			element.value = value;
			element.dispatchEvent(new Event("input", { bubbles: true }));
		}

		it("offers Edit Case, Archive and Delete to a moderator, and nothing below that level", async () => {
			openDetail({ canEdit: false });
			const component = await openDialog();
			expect(dialogButton("History")).toBeDefined();
			expect(dialogButton("Edit Case")).toBeUndefined();
			expect(dialogButton("Archive")).toBeUndefined();
			expect(dialogButton("Delete")).toBeUndefined();
			component.unmount();

			openDetail({ canEdit: true });
			const moderator = await openDialog();
			expect(dialogButton("Edit Case")).toBeDefined();
			expect(dialogButton("Archive")).toBeDefined();
			expect(dialogButton("Delete")).toBeDefined();
			moderator.unmount();
			mockDetail.value = null;
		});

		it("sends only what changed, and shows the list the case as the bot saved it", async () => {
			mockEdit.mockReset().mockResolvedValue({
				ok: true,
				value: { changes: [], warnings: ["The member has direct messages closed."] },
			});
			mockPatchEntries.mockReset();
			openDetail({});
			const component = await openDialog();

			dialogButton("Edit Case")?.click();
			await vi.waitFor(() => {
				expect(document.querySelector('[role="dialog"] form')).not.toBeNull();
			});
			const [reason] = [...document.querySelectorAll<HTMLTextAreaElement>("textarea")];
			if (!reason) throw new Error("the form has no reason field");
			type(reason, "Spam in #general");
			await nextTick();
			dialogButton("Save changes")?.click();

			await vi.waitFor(() => {
				expect(mockEdit).toHaveBeenCalledWith({
					notify: false,
					reason: "Spam in #general",
				});
			});
			await vi.waitFor(() => {
				expect(document.querySelector('[role="status"]')?.textContent).toContain(
					"The case was updated.",
				);
			});
			expect(document.querySelector('[role="status"]')?.textContent).toContain(
				"The member has direct messages closed.",
			);
			expect(mockPatchEntries).toHaveBeenCalledOnce();

			component.unmount();
			mockDetail.value = null;
		});

		it("keeps the list's row when the case cannot be read again after a change", async () => {
			mockEdit
				.mockReset()
				.mockResolvedValue({ ok: true, value: { changes: [], warnings: [] } });
			mockPatchEntries.mockReset();
			openDetail({});
			const component = await openDialog();
			mockCaseStatus.value = "error";

			dialogButton("Edit Case")?.click();
			await vi.waitFor(() => {
				expect(document.querySelector('[role="dialog"] form')).not.toBeNull();
			});
			const [reason] = [...document.querySelectorAll<HTMLTextAreaElement>("textarea")];
			if (!reason) throw new Error("the form has no reason field");
			type(reason, "Another reason");
			await nextTick();
			dialogButton("Save changes")?.click();

			await vi.waitFor(() => {
				expect(mockEdit).toHaveBeenCalledOnce();
			});
			await vi.waitFor(() => {
				expect(document.querySelector('[role="status"]')?.textContent).toContain(
					"The case was updated.",
				);
			});
			expect(mockPatchEntries).not.toHaveBeenCalled();

			mockCaseStatus.value = "success";
			component.unmount();
			mockDetail.value = null;
		});

		it("keeps the form open and says why when the bot refuses", async () => {
			mockEdit.mockReset().mockResolvedValue({
				code: "invalid",
				errors: ["duration: The case does not take a duration."],
				ok: false,
			});
			openDetail({});
			const component = await openDialog();

			dialogButton("Edit Case")?.click();
			await vi.waitFor(() => {
				expect(document.querySelector('[role="dialog"] form')).not.toBeNull();
			});
			const [reason] = [...document.querySelectorAll<HTMLTextAreaElement>("textarea")];
			if (!reason) throw new Error("the form has no reason field");
			type(reason, "New reason");
			await nextTick();
			dialogButton("Save changes")?.click();

			await vi.waitFor(() => {
				expect(document.querySelector('[role="alert"]')?.textContent).toContain(
					"duration: The case does not take a duration.",
				);
			});
			expect(document.querySelector('[role="dialog"] form')).not.toBeNull();

			component.unmount();
			mockDetail.value = null;
		});

		it("drops a deleted case from the list and closes the dialog", async () => {
			mockRemove.mockReset().mockResolvedValue({ ok: true, value: null });
			mockPatchEntries.mockReset();
			openDetail({});
			const component = await openDialog();

			dialogButton("Delete")?.click();
			await vi.waitFor(() => {
				expect(dialogButton("Delete case")).toBeDefined();
			});
			dialogButton("Delete case")?.click();

			await vi.waitFor(() => {
				expect(mockRemove).toHaveBeenCalledOnce();
				expect(mockPatchEntries).toHaveBeenCalledOnce();
			});
			const patch = mockPatchEntries.mock.calls[0]?.[0] as (
				current: ModerationLogEntry[],
			) => ModerationLogEntry[];
			expect(patch(mockEntries.value)).toEqual([]);
			await vi.waitFor(() => {
				expect(document.querySelector('[role="dialog"]')).toBeNull();
			});

			component.unmount();
			mockDetail.value = null;
		});
	});
});

import { ManaAppSidebar } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";

const GROUPS = [
	{ id: "top", items: [{ id: "overview", label: "Overview", icon: "ic:round-home" }] },
	{
		collapsible: true,
		id: "views",
		items: [
			{ id: "channels", label: "Channels" },
			{ id: "team", label: "Team" },
		],
		label: "Views",
	},
];

describe("ManaAppSidebar", () => {
	it("marks the active item and says which one was picked", async () => {
		const sidebar = await mountSuspended(ManaAppSidebar, {
			props: { activeId: "overview", groups: GROUPS, label: "Sections" },
		});
		expect(sidebar.get("nav").attributes("aria-label")).toBe("Sections");
		const current = sidebar.get('[aria-current="page"]');
		expect(current.text()).toBe("Overview");
		expect(current.attributes("data-active")).toBe("true");

		const team = sidebar
			.findAll(".mana-app-sidebar-item")
			.find((item) => item.text() === "Team");
		await team!.trigger("click");
		expect(sidebar.emitted("select")).toStrictEqual([["team"]]);
	});

	it("folds a group away, and a filter shows every match", async () => {
		const sidebar = await mountSuspended(ManaAppSidebar, {
			props: {
				groups: GROUPS,
				label: "Sections",
				searchable: true,
				searchPlaceholder: "Filter",
			},
		});
		const toggle = sidebar.get(".mana-app-sidebar-group-toggle");
		await toggle.trigger("click");
		expect(toggle.attributes("aria-expanded")).toBe("false");
		expect(sidebar.text()).not.toContain("Team");

		await sidebar.get('input[type="search"]').setValue("tea");
		expect(sidebar.findAll(".mana-app-sidebar-item").map((item) => item.text())).toStrictEqual([
			"Team",
		]);

		await sidebar.get('input[type="search"]').setValue("nothing");
		expect(sidebar.get(".mana-app-sidebar-empty").text()).toBe("Nothing matches");
	});

	it("leaves the folding to a parent that keeps it", async () => {
		const sidebar = await mountSuspended(ManaAppSidebar, {
			props: { collapsed: { views: true }, groups: GROUPS, label: "Sections" },
		});
		expect(sidebar.text()).not.toContain("Channels");
		await sidebar.get(".mana-app-sidebar-group-toggle").trigger("click");
		expect(sidebar.emitted("toggleGroup")).toStrictEqual([["views"]]);
		// Still folded until the parent says otherwise.
		expect(sidebar.text()).not.toContain("Channels");
	});

	// The general entries stay in reach while the long list under them scrolls.
	it("puts the fixed groups first, in the block that stays at the top", async () => {
		const sidebar = await mountSuspended(ManaAppSidebar, {
			props: {
				groups: [GROUPS[1]!, { ...GROUPS[0]!, fixed: true }],
				label: "Sections",
			},
		});
		const labels = sidebar.findAll(".mana-app-sidebar-item").map((item) => item.text());
		expect(labels).toEqual(["Overview", "Channels", "Team"]);
		const fixed = sidebar.get(".mana-app-sidebar-fixed");
		expect(fixed.text()).toContain("Overview");
		expect(fixed.text()).not.toContain("Channels");
	});
});

import { GuildMemberPicker } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { http } from "msw";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "~~/test/nuxt/interaction";
import { jsonResolver, server } from "~~/test/nuxt/msw";

const GUILD_ID = "123456789012345678";
const KNOWN = "200000000000000001";
const GONE = "200000000000000099";
const FOUND = "200000000000000002";

function member(id: string, username: string, globalName: string) {
	return {
		guildId: GUILD_ID,
		id,
		joinedTimestamp: null,
		premiumSinceTimestamp: null,
		roles: [],
		user: { avatar: null, bot: false, discriminator: "0", globalName, id, username },
	};
}

server.use(
	http.get(
		`/api/guilds/${GUILD_ID}/members/search`,
		jsonResolver((request) => {
			const query = Object.fromEntries(new URL(request.url).searchParams);
			if (query["query"] === "zzz" || String(query["query"]).startsWith("@")) return [];
			if (query["query"]) return [member(FOUND, "stella", "Stella")];
			const ids = String(query["ids"] ?? "").split(",");
			return ids.includes(KNOWN) ? [member(KNOWN, "helper", "Helpful Person")] : [];
		}),
	),
);

// Accessibility audits for GuildMemberPicker live in test/nuxt/a11y.spec.ts.
describe("GuildMemberPicker", () => {
	it("shows a picked member by name", async () => {
		const wrapper = await mountSuspended(GuildMemberPicker, {
			props: { ids: [KNOWN], guildId: GUILD_ID, label: "Members" },
		});
		await vi.waitFor(() => expect(wrapper.text()).toContain("Helpful Person"));
	});

	it("keeps a member who left the server, by id", async () => {
		const wrapper = await mountSuspended(GuildMemberPicker, {
			props: { ids: [GONE], guildId: GUILD_ID, label: "Members" },
		});
		await vi.waitFor(() => expect(wrapper.text()).toContain("Not in the server"));
		expect(wrapper.text()).toContain(GONE);
	});

	it("searches the members in a dialog and adds the one ticked to the earlier picks", async () => {
		const wrapper = await mountSuspended(GuildMemberPicker, {
			attachTo: document.body,
			props: {
				"ids": [KNOWN],
				"guildId": GUILD_ID,
				"label": "Members",
				"onUpdate:ids": (value: string[]) => wrapper.setProps({ ids: value }),
			},
		});
		await wrapper.get(".select-chips-add").trigger("click");
		const dialog = await vi.waitFor(() => {
			const found = document.querySelector<HTMLElement>("[role=dialog]");
			expect(found).not.toBeNull();
			return found!;
		});
		// Nothing is listed, and no search is made, before something is typed.
		expect(dialog.textContent).toContain("Type a name or paste a user ID to search.");
		expect(dialog.querySelectorAll("input[type=checkbox]")).toHaveLength(0);

		const search = dialog.querySelector<HTMLInputElement>("input[type=search]");
		if (!search) throw new Error("The dialog has no search");
		await userEvent.type(search, "ste");
		const row = await vi.waitFor(
			() => {
				const found = dialog.querySelector<HTMLInputElement>("input[type=checkbox]");
				expect(found).not.toBeNull();
				return found!;
			},
			{ timeout: 4000 },
		);
		const label = row.closest("label");
		expect(label?.textContent).toContain("Stella");
		expect(label?.textContent).toContain("@stella");
		// A member found by the search shows their avatar, not the mark of one who left.
		expect(label?.querySelector("img")).not.toBeNull();

		await userEvent.click(row);
		expect(wrapper.emitted("update:ids")?.at(-1)).toEqual([[KNOWN, FOUND]]);
		wrapper.unmount();
	});

	it("searches a name typed with the @ Discord writes before it", async () => {
		const wrapper = await mountSuspended(GuildMemberPicker, {
			attachTo: document.body,
			props: { ids: [], guildId: GUILD_ID, label: "Members" },
		});
		await wrapper.get(".select-chips-add").trigger("click");
		const search = await vi.waitFor(() => {
			const found = document.querySelector<HTMLInputElement>(
				"[role=dialog] input[type=search]",
			);
			expect(found).not.toBeNull();
			return found!;
		});
		await userEvent.type(search, "@ste");
		await vi.waitFor(
			() =>
				expect(document.querySelector("[role=dialog] input[type=checkbox]")).not.toBeNull(),
			{ timeout: 4000 },
		);
		wrapper.unmount();
	});

	it("says so when no member matches the search", async () => {
		const wrapper = await mountSuspended(GuildMemberPicker, {
			attachTo: document.body,
			props: { ids: [], guildId: GUILD_ID, label: "Members" },
		});
		await wrapper.get(".select-chips-add").trigger("click");
		const search = await vi.waitFor(() => {
			const found = document.querySelector<HTMLInputElement>(
				"[role=dialog] input[type=search]",
			);
			expect(found).not.toBeNull();
			return found!;
		});
		await userEvent.type(search, "zzz");
		await vi.waitFor(
			() => expect(document.body.textContent).toContain("No member matches “zzz”."),
			{ timeout: 4000 },
		);
		wrapper.unmount();
	});

	it("drops a member when their chip is removed", async () => {
		const wrapper = await mountSuspended(GuildMemberPicker, {
			props: { ids: [KNOWN, GONE], guildId: GUILD_ID, label: "Members" },
		});
		await vi.waitFor(() => expect(wrapper.text()).toContain("Helpful Person"));
		await wrapper.get('button[aria-label="Remove Helpful Person"]').trigger("click");
		expect(wrapper.emitted("update:ids")?.at(-1)).toEqual([[GONE]]);
	});
});

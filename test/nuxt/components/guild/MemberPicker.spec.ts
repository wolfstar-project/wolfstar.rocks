import { GuildMemberPicker } from "#components";
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import { getQuery } from "h3";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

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

registerEndpoint(`/api/guilds/${GUILD_ID}/members/search`, {
	method: "GET",
	handler: (event) => {
		const query = getQuery(event);
		if (query["query"]) return [member(FOUND, "stella", "Stella")];
		const ids = String(query["ids"] ?? "").split(",");
		return ids.includes(KNOWN) ? [member(KNOWN, "helper", "Helpful Person")] : [];
	},
});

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

	it("searches the members and adds the one picked to the earlier picks", async () => {
		const wrapper = await mountSuspended(GuildMemberPicker, {
			attachTo: document.body,
			props: { ids: [KNOWN], guildId: GUILD_ID, label: "Members" },
		});
		const input = wrapper.get<HTMLInputElement>("input[role='combobox']");
		expect(wrapper.get("label").attributes("for")).toBe(input.attributes("id"));

		await userEvent.click(input.element);
		await userEvent.type(input.element, "ste");
		const option = await vi.waitFor(
			() => {
				const found = [...document.querySelectorAll<HTMLElement>("[role='option']")].find(
					(entry) => entry.textContent?.includes("Stella"),
				);
				expect(found).toBeDefined();
				return found!;
			},
			{ timeout: 4000 },
		);
		// A member found by the search shows their avatar, not the mark of one who left.
		expect(option.querySelector("img")).not.toBeNull();
		await userEvent.click(option);
		expect(wrapper.emitted("update:ids")?.at(-1)).toEqual([[KNOWN, FOUND]]);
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

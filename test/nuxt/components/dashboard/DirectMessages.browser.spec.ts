import type { Announcement } from "#shared/types/announcement";
import { DashboardDirectMessageThread } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { MOCK_ANNOUNCEMENTS, MOCK_COMPONENTS_V2 } from "~~/test/mocks/announcements";
// Only the dashboard layout loads Mana's stylesheet: the layout checks below
// must measure the thread as that layout draws it.
import "~/assets/css/mana.css";

/** Puts the posts in the thread as if they were read, so no request is made. */
function showPosts(posts: Announcement[]) {
	useState("dm:posts").value = { wolfstar: posts };
	useState("dm:status").value = { wolfstar: "ready" };
}

describe("dashboard direct messages, as drawn", () => {
	beforeAll(async () => {
		await page.viewport(1280, 900);
	});

	beforeEach(() => {
		localStorage.removeItem("wolfstar-dm-read");
		showPosts(MOCK_ANNOUNCEMENTS);
		useState("dm:thread").value = "wolfstar";
		useState("home:page").value = "thread";
	});

	// The link floats over the post above, so while it is hidden a click there
	// must reach that post, not open this one in Discord.
	it("takes no clicks from its hidden 'Open in Discord' link", async () => {
		const thread = await mountSuspended(DashboardDirectMessageThread, {
			attachTo: document.body,
		});

		await vi.waitFor(() => expect(thread.findAll('[role="article"]')).toHaveLength(2));
		const link = thread.get<HTMLElement>('[role="article"] a.dm-open').element;
		expect(getComputedStyle(link).pointerEvents).toBe("none");
		thread.unmount();
	});

	// A phone has no room to spare beside a post's name and time: the thread
	// must fit the screen, never scroll sideways.
	it("fits a phone's width without scrolling sideways", async () => {
		await page.viewport(390, 844);
		showPosts([
			MOCK_ANNOUNCEMENTS[0]!,
			{ ...MOCK_ANNOUNCEMENTS[1]!, components: MOCK_COMPONENTS_V2, embeds: [] },
		]);
		const thread = await mountSuspended(DashboardDirectMessageThread, {
			attachTo: document.body,
		});

		await vi.waitFor(() => expect(thread.findAll('[role="article"]')).toHaveLength(2));
		const log = thread.get<HTMLElement>('[role="log"]').element;
		expect(log.scrollWidth).toBeLessThanOrEqual(log.clientWidth);
		thread.unmount();
		await page.viewport(1280, 900);
	});

	// Discord's phone keeps a post's name, tag and time on one line, sets the
	// text close to the avatar, and leaves a gap between a day's date and its
	// first post: Mana's wide gutters and its zeroed first gap broke all three.
	it("lays a post out on a phone as Discord's phone does", async () => {
		await page.viewport(390, 844);
		showPosts([{ ...MOCK_ANNOUNCEMENTS[1]!, components: MOCK_COMPONENTS_V2, embeds: [] }]);
		const thread = await mountSuspended(DashboardDirectMessageThread, {
			attachTo: document.body,
		});

		await vi.waitFor(() => expect(thread.findAll('[role="article"]')).toHaveLength(1));
		const rect = (selector: string) => thread.get(selector).element.getBoundingClientRect();
		const log = rect('[role="log"]');
		const avatar = rect(".avatar_2i8Bfm");
		const header = rect(".header_2i8Bfm");
		// The avatar sits at the log's padding, the text 12px past it.
		expect(avatar.left).toBe(log.left + 16);
		expect(rect(".contents_2i8Bfm").left).toBe(avatar.right + 12);
		// One line of name, tag and time.
		expect(header.height).toBeLessThan(26);
		// The date is clear of the post's name.
		expect(rect(".content_4TfzT5").bottom).toBeLessThan(header.top);
		thread.unmount();
		await page.viewport(1280, 900);
	});
});

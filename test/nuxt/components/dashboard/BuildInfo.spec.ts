import { DashboardBuildInfo } from "#components";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";

describe("DashboardBuildInfo", () => {
	it("shows the version and the short commit, linking the commit on GitHub", async () => {
		const wrapper = await mountSuspended(DashboardBuildInfo);

		// The test build: version 0.0.0 on the dev environment, commit 704987b.
		expect(wrapper.text()).toContain("v0.0.0");
		const commit = wrapper.find('a[href*="/commit/"]');
		expect(commit.text()).toContain("704987b");
		expect(commit.attributes("href")).toBe(
			"https://github.com/wolfstar-project/wolfstar.rocks/commit/704987bba88909f3782d792c224bde989569acb9",
		);
		// Only a release links its version: a dev build has no tag.
		expect(wrapper.find('a[href*="/releases/"]').exists()).toBe(false);
	});
});
